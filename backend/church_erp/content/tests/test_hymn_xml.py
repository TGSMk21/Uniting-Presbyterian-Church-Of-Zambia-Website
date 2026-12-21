"""Tests for parsing and importing Android strings.xml hymnbooks."""
from io import StringIO
from pathlib import Path
import tempfile

from django.core.management import call_command
from django.test import TestCase

from church_erp.content.hymn_xml import parse_hymns_xml
from church_erp.content.models import Hymn


SAMPLE_XML = """<?xml version="1.0" encoding="utf-8"?>
<resources>
    <string name="hymn1">Hymn 1</string>
    <string name="hymt1">Holy, Holy, Holy, Lord God Almighty!</string>
    <string name="Hymn1">Nicaea—S22,C1, F101\\n\\n I. Holy, Holy, Holy,\\n Lord God Almighty!\\n\\n 2. Holy, Holy, Holy!\\n All the saints adore Thee,</string>

    <string name="hymn101">Hymn 101</string>
    <string name="hymt101">Hark! tis the Shepherd's voice I hear</string>
    <string name="Hymn101"> Bring them in___S752 1 Hark! 'tis the shepherd\\'s voice I hear,\\n Out in the desert dark and drear,\\n\\n Bring them in, bring them in!\\n Bring them in from the folds of sin;\\n\\n 2 Who\\'ll go and help this Shepherd kind,\\n Help Him the wandering ones to find?</string>

    <string name="hymn99">Hymn 99</string>
    <string name="hymt99">What a Friend we have in Jesus</string>
    <string name="Hymn99"> Come believing___S381\\n\\n 1 Once again the Gospel message\\n From the Saviour you have heard,\\n\\n Come believing!\\n\\n 2 Jesus for your choice is waiting;</string>

    <string name="hymn199">Hymn 199</string>
    <string name="hymt199">What a Friend we have in Jesus</string>
    <string name="Hymn199"> Converse___C701\\n\\n 1 What a Friend we have in Jesus\\n All our sins and grief to bear!</string>

    <string name="nyimbo10">Nyimbo 10</string>
    <string name="nyit10">Yesu wathu Mbuyeyo</string>
    <string name="Nyimbo10"> 1 Yesu wathu Mbuyeyo\\n Alandira onsewo\\n\\n Imba kawiri ndi kawirinso,\\n Yesu Ambuye sakanatu.\\n\\n 2 Idzatu kwa Yesuyo,\\n Apumitsa inunso.</string>

    <string name="nyimbo71">Nyimbo 71</string>
    <string name="nyit71">Mubwere kuno Mzimu 'Nu</string>
    <string name="Nyimbo71"> 1 Mubwere kuno Mzimu \\'Nu,\\n Mukhale m\\'mtima mwangamo\\n\\n Ndipatsa inu mtimawu. 2 Mukonze mtima wangawu,\\n Ndi zofuna zakezo.</string>

    <string name="sumu8">Sumu 8 (Salmo 90)</string>
    <string name="sumt8">Chiuta mbukharo withu</string>
    <string name="Sumu8"> Chiuta mbukharo withu\\n Gorlitz Gesangbuch, 1599\\n\\n 1. Chiuta mbukharo withu,\\n Muwiro na mwiro;\\n\\n 2. Mapiri ghandalengeke,\\n Vyaru vindaŵeko,</string>

    <string name="sumu194">Sumu 194</string>
    <string name="sumt194">Lizgani mbata 'mwe</string>
    <string name="Sumu194"> Lizgani mbata \\'mwe\\n John Goss (1800-80)\\n\\n 1. Lizgani mbata \\'mwe,\\n yiri na uthenga;\\n\\n Mwaka wa wanangwa wiza,\\n Mwa ŵazga mose muwerere!\\n\\n 2. Yesu msofi mkuru\\n watipepesezga,\\n\\nnnnnnnnn 3. Mupulike mazgu,\\n uthenga wa wezi,</string>

    <string name="sumu199">Sumu 199</string>
    <string name="sumt199">Yesu Mponoski wane</string>
    <string name="Sumu199"> Yesu Mponoski wane\\n E.E. Hasty (arr.)\\n\\n 1. Yesu Mponoski wane wakiza,\\n Wakapenja ine.\\n\\n Wakapenja ine, wakapenja ine;\\n\\n 2. Yesu wakafuta m\\'randu wane,\\n Wakafwira ine.\\n\\n Wakafwira ine, wakafwira ine;</string>

    <string name="sumu462">Sumu 462</string>
    <string name="sumt462">Amen</string>
    <string name="Sumu462"> Wavigaŵa vitatu)\\n\\n Amen Amen Amen</string>
</resources>
"""


class HymnXmlParserTests(TestCase):
    def test_parses_all_three_collections_in_numeric_order_and_handles_edge_cases(self):
        hymns, warnings = parse_hymns_xml(SAMPLE_XML)
        by_key = {(h.collection, h.number): h for h in hymns}

        # Numeric ordering (1, 99, 101, 199 — not alphabetical 1, 101, 199, 99)
        eng_nums = [h.number for h in hymns if h.collection == "english"]
        self.assertEqual(eng_nums, [1, 99, 101, 199])

        # English #1: Roman numeral I. stripped, em-dash cleaned in notes
        e1 = by_key[("english", 1)]
        self.assertEqual(e1.notes, "Nicaea: S22,C1, F101")
        self.assertEqual(e1.verses, [
            "Holy, Holy, Holy,\nLord God Almighty!",
            "Holy, Holy, Holy!\nAll the saints adore Thee,",
        ])
        self.assertEqual(e1.chorus, "")

        # English #101: inline verse 1 separated from tune header + chorus extracted
        e101 = by_key[("english", 101)]
        self.assertEqual(e101.notes, "Bring them in: S752")
        self.assertEqual(len(e101.verses), 2)
        self.assertTrue(e101.verses[0].startswith("Hark! 'tis the shepherd's voice I hear,"))
        self.assertTrue(e101.chorus.startswith("Bring them in, bring them in!"))

        # English #99: copy-pasted duplicate title replaced with verse 1 line 1 + warning emitted
        e99 = by_key[("english", 99)]
        self.assertEqual(e99.title, "Once again the Gospel message")
        self.assertEqual(e99.chorus, "Come believing!")
        self.assertTrue(any("english #99" in w for w in warnings))
        # English #199 keeps the real title
        self.assertEqual(by_key[("english", 199)].title, "What a Friend we have in Jesus")

        # Chewa #10: no header, chorus extracted between v1 and v2
        c10 = by_key[("chewa", 10)]
        self.assertEqual(c10.notes, "")
        self.assertEqual(len(c10.verses), 2)
        self.assertIn("Imba kawiri", c10.chorus)

        # Chewa #71: inline mid-stanza verse 2 split cleanly
        c71 = by_key[("chewa", 71)]
        self.assertEqual(len(c71.verses), 2)
        self.assertTrue(c71.verses[1].startswith("Mukonze mtima wangawu,"))

        # Tumbuka #8: duplicate title stripped from header, Salmo 90 pulled from label into notes
        t8 = by_key[("tumbuka", 8)]
        self.assertEqual(t8.notes, "Gorlitz Gesangbuch, 1599\nSalmo 90")
        self.assertEqual(len(t8.verses), 2)

        # Tumbuka #194: stray nnnnnnnn prefix cleaned from verse 3
        t194 = by_key[("tumbuka", 194)]
        self.assertEqual(len(t194.verses), 3)
        self.assertTrue(t194.verses[2].startswith("Mupulike mazgu,"))
        self.assertIn("Mwaka wa wanangwa", t194.chorus)

        # Tumbuka #199: verse-specific refrains kept attached to each verse (nothing lost)
        t199 = by_key[("tumbuka", 199)]
        self.assertEqual(t199.chorus, "")
        self.assertEqual(len(t199.verses), 2)
        self.assertIn("Wakapenja ine, wakapenja ine;", t199.verses[0])
        self.assertIn("Wakafwira ine, wakafwira ine;", t199.verses[1])

        # Tumbuka #462: single-stanza Amen + stray ')' cleaned from notes
        t462 = by_key[("tumbuka", 462)]
        self.assertEqual(t462.notes, "Wavigaŵa vitatu")
        self.assertEqual(t462.verses, ["Amen Amen Amen"])


class ImportHymnsXmlCommandTests(TestCase):
    def test_dry_run_and_idempotent_import(self):
        with tempfile.TemporaryDirectory() as tmp:
            xml_path = Path(tmp) / "strings.xml"
            xml_path.write_text(SAMPLE_XML, encoding="utf-8")

            out = StringIO()
            call_command("import_hymns_xml", str(xml_path), dry_run=True, stdout=out, stderr=StringIO())
            self.assertIn("Dry run OK: 10 hymns valid", out.getvalue())
            self.assertEqual(Hymn.objects.count(), 0)

            out2 = StringIO()
            call_command("import_hymns_xml", str(xml_path), collection="chewa", stdout=out2, stderr=StringIO())
            self.assertIn("2 created", out2.getvalue())
            self.assertEqual(Hymn.objects.filter(collection="chewa").count(), 2)

            out3 = StringIO()
            call_command("import_hymns_xml", str(xml_path), stdout=out3, stderr=StringIO())
            self.assertIn("8 created, 0 updated, 2 unchanged", out3.getvalue())
            self.assertEqual(Hymn.objects.count(), 10)
