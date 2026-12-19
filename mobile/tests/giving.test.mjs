import { test } from "node:test";
import assert from "node:assert/strict";
import {
  FINAL, GIVING_KEYS, HISTORY_LIMIT, amountProblem, cancelGift, clearPending, displayPhone, failureReason, followGift,
  giftLabel, giftSnapshot, giftStatusMeta, historySummary, kwacha, loadGivingInfo, mergeGift, needsRefresh, networkFor,
  networkName, newKey, nextCheckIn, normalisePhone, parseAmount, readHistory, readNumber, readPending, receiptText,
  refreshHistory, rememberNumber, saveGiftToHistory, startGift, totalLine, writePending,
} from "../src/lib/giving.js";
import { memoryPrefs } from "../src/lib/storage.js";
import { keysToRemove } from "../src/lib/wipe.js";

const BASE = "https://example.test/api";

function fakeFetch(responses) {
  const calls = [];
  const impl = async (url, options = {}) => {
    calls.push({ url, ...options, body: options.body ? JSON.parse(options.body) : undefined });
    const next = responses.shift();
    if (next instanceof Error) throw next;
    return { status: next.status, json: async () => next.body };
  };
  return { impl, calls };
}

const GIFT = {
  token: "tok_abcdefghijklmnop", reference: "UPCZ-G-0D94473BFCA6", status: "received", amount: "100.00", fee: "2.50",
  total: "102.50", giving_type: "project", project: "Church roof", branch: { slug: "chilanga", name: "Chilanga Presbyterian Church" },
  network: "AirtelMoney", transaction_id: "MP231213.1234.A56789", created_at: "2026-12-13T09:00:00Z", received_at: "2026-12-13T09:01:00Z",
};

test("phone numbers: the forms people type become 260 numbers, and the network is worked out", () => {
  for (const typed of ["0971234567", "097 123 4567", "+260971234567", "260-97-123-4567", "971234567"]) {
    assert.equal(normalisePhone(typed), "260971234567", typed);
  }
  assert.equal(networkFor("0971234567"), "Airtel Money");
  assert.equal(networkFor("0771234567"), "Airtel Money");
  assert.equal(networkFor("0961234567"), "MTN MoMo");
  assert.equal(networkFor("0761234567"), "MTN MoMo");
  assert.equal(networkFor("0951234567"), "Zamtel Kwacha");
  for (const bad of ["", "12345", "0211234567", "0981234567x", "09712345678", "abc", null]) {
    assert.equal(normalisePhone(bad), "", String(bad));
    assert.equal(networkFor(bad), "");
  }
  assert.equal(displayPhone("260971234567"), "097 123 4567");
});

test("network names read as the brand", () => {
  assert.equal(networkName("AirtelMoney"), "Airtel Money");
  assert.equal(networkName("MtnMoney"), "MTN MoMo");
  assert.equal(networkName("ZamtelKwacha"), "Zamtel Kwacha");
  assert.equal(networkName("Other"), "Other");
  assert.equal(networkName(null), "");
});

test("amounts: kwacha with up to two decimals, within the limits", () => {
  assert.equal(parseAmount("100"), "100.00");
  assert.equal(parseAmount("50.5"), "50.50");
  assert.equal(parseAmount("1,000"), "1000.00");
  assert.equal(parseAmount(" 20 "), "20.00");
  for (const bad of ["", "0", "0.99", "10000.01", "1e3", "-5", "12.345", "K100", "abc"]) {
    assert.equal(parseAmount(bad), null, bad);
  }
  assert.equal(parseAmount("600", { min: 1, max: 500 }), null);
  assert.equal(amountProblem(""), "Choose or enter an amount.");
  assert.equal(amountProblem("100"), "");
  assert.match(amountProblem("0"), /from K1\.00 to K10,000\.00/);
});

test("the total line shows the gift, the fee and what is charged", () => {
  assert.equal(totalLine({ amount: "100.00", fee: "2.50", total: "102.50" }), "Gift K100.00 + fee K2.50 = K102.50");
  assert.equal(totalLine({ amount: "100.00", fee: "0.00", total: "100.00" }), "Gift K100.00, no fee");
  assert.equal(kwacha("10000"), "K10,000.00");
});

test("each gift gets a random key the server accepts", () => {
  const keys = new Set(Array.from({ length: 50 }, () => newKey()));
  assert.equal(keys.size, 50);
  for (const key of keys) assert.match(key, /^[A-Za-z0-9_-]{16,64}$/);
});

test("Lipila's failure words read plainly, and say no money was taken", () => {
  assert.match(failureReason("Transaction cancelled by user"), /cancelled on your phone/);
  assert.match(failureReason("Insufficient funds"), /isn't enough money/);
  assert.match(failureReason("Request timed out"), /timed out/);
  assert.match(failureReason("Invalid PIN"), /PIN wasn't accepted/);
  assert.match(failureReason(""), /didn't go through/);
  assert.match(failureReason(undefined), /No money was taken/);
});

test("the receipt says what was given, where, and the references", () => {
  const text = receiptText(GIFT);
  assert.match(text, /^Thank you\. K100\.00 received for Chilanga Presbyterian Church, church roof\./);
  assert.match(text, /Reference: UPCZ-G-0D94473BFCA6/);
  assert.match(text, /Airtel Money transaction: MP231213\.1234\.A56789/);
  assert.match(text, /Total paid: K102\.50/);
  assert.match(text, /Uniting Presbyterian Church in Zambia$/);
  assert.doesNotMatch(text, /2609/, "the payer's number is not in the receipt");
  assert.equal(giftLabel({ giving_type: "tithe" }), "Tithe");
});

test("starting a gift sends the details once and reads every kind of answer", async () => {
  const details = { branch: "chilanga", giving_type: "tithe", amount: "100.00", phone: "260971234567", name: "", key: newKey(), give_again: false };
  const { impl, calls } = fakeFetch([
    { status: 201, body: { ...GIFT, status: "pending" } },
    { status: 409, body: { error: "You gave K100.00 a few minutes ago. Give again?", repeat: true } },
    { status: 429, body: { error: "Too many gifts from this number in the last hour. Please try again later." } },
    { status: 503, body: { error: "closed" } },
    new Error("offline"),
    { status: 500, body: null },
    { status: 500, body: { detail: "Something went wrong on our side.", reference: "E-7F3K2Q" } },
    { status: 400, body: { error: "Enter a Zambian Mobile Money number, such as 0971234567." } },
    { status: 429, body: { detail: "Too many tries in a short time. Wait 37 seconds, then try again." } },
  ]);
  const ok = await startGift(details, { fetchImpl: impl, base: BASE });
  assert.equal(ok.ok, true);
  assert.equal(calls[0].url, `${BASE}/app/giving/`);
  assert.equal(calls[0].method, "POST");
  assert.deepEqual(calls[0].body, details);
  assert.equal(calls[0].headers["content-type"], "application/json");

  const repeat = await startGift(details, { fetchImpl: impl, base: BASE });
  assert.deepEqual([repeat.ok, repeat.repeat], [false, true]);
  assert.match((await startGift(details, { fetchImpl: impl, base: BASE })).error, /Too many gifts/);
  assert.match((await startGift(details, { fetchImpl: impl, base: BASE })).error, /isn't open yet/);
  const offline = await startGift(details, { fetchImpl: impl, base: BASE });
  assert.deepEqual([offline.ok, offline.retry], [false, true]);
  // A crash may come after Lipila was asked, so it never promises no money moved.
  const crash = (await startGift(details, { fetchImpl: impl, base: BASE })).error;
  assert.match(crash, /may not have started\. If a Mobile Money prompt arrives, approve it/);
  assert.doesNotMatch(crash, /No money was taken|reference/);
  assert.match((await startGift(details, { fetchImpl: impl, base: BASE })).error, /tell the church office this reference: E-7F3K2Q\.$/);
  // A refusal does promise it, once.
  assert.equal((await startGift(details, { fetchImpl: impl, base: BASE })).error,
    "Enter a Zambian Mobile Money number, such as 0971234567. No money was taken.");
  // The server's own wait message is used, read from "detail" as well as "error".
  assert.match((await startGift(details, { fetchImpl: impl, base: BASE })).error, /Wait 37 seconds/);
});

test("server trouble is never reported as no internet", async () => {
  const { impl } = fakeFetch([
    { status: 500, body: null },
    new Error("offline"),
    { status: 502, body: null },
    { status: 429, body: null },
  ]);
  const waiting = await followGift(GIFT.token, { fetchImpl: impl, base: BASE });
  assert.match(waiting.error, /server is having trouble\. The app will keep checking/);
  assert.equal(waiting.offline, undefined);
  const offline = await followGift(GIFT.token, { fetchImpl: impl, base: BASE });
  assert.deepEqual([offline.offline, offline.error], [true, "No internet right now. The app will keep checking."]);
  const info = await loadGivingInfo({ branch: "chilanga", fetchImpl: impl, base: BASE });
  assert.equal(info.error, "The church's server is having trouble. Please try again in a few minutes.");
  assert.match((await loadGivingInfo({ branch: "chilanga", fetchImpl: impl, base: BASE })).error, /Too many tries/);
});

test("following a gift, and asking for the fee and the branch's projects", async () => {
  const { impl, calls } = fakeFetch([
    { status: 200, body: GIFT },
    { status: 404, body: { error: "No such gift" } },
    { status: 200, body: { open: true, min: "1.00", max: "10000.00", amount: "100.00", fee: "2.50", total: "102.50", projects: [] } },
  ]);
  assert.equal((await followGift(GIFT.token, { fetchImpl: impl, base: BASE })).gift.status, "received");
  assert.equal(calls[0].url, `${BASE}/app/giving/${GIFT.token}/`);
  assert.equal((await followGift("gone_token_12345678", { fetchImpl: impl, base: BASE })).gone, true);
  assert.equal((await followGift("../staff/", { fetchImpl: impl, base: BASE })).gone, true, "a strange token is never sent");
  assert.equal(calls.length, 2);
  const info = await loadGivingInfo({ branch: "chilanga", amount: "100.00", fetchImpl: impl, base: BASE });
  assert.equal(info.data.fee, "2.50");
  assert.equal(calls[2].url, `${BASE}/app/giving/?branch=chilanga&amount=100.00`);
});

test("checks come quickly at first, then less often", () => {
  assert.equal(nextCheckIn(0), 3000);
  assert.equal(nextCheckIn(2 * 60_000), 6000);
  assert.equal(nextCheckIn(10 * 60_000), 15_000);
  assert.ok(FINAL.has("received") && FINAL.has("failed") && !FINAL.has("pending") && !FINAL.has("no_answer"));
});

test("a waiting gift is kept by its token only, for two days", async () => {
  const prefs = memoryPrefs();
  await writePending(prefs, GIFT, 1000);
  assert.deepEqual(JSON.parse(prefs.store[GIVING_KEYS.pending]), { token: GIFT.token, startedAt: 1000 });
  assert.equal((await readPending(prefs, 2000)).token, GIFT.token);
  assert.equal(await readPending(prefs, 1000 + 3 * 24 * 60 * 60 * 1000), null);
  await clearPending(prefs);
  assert.equal(await readPending(prefs, 2000), null);
});

test("the number is remembered only when asked, and forgotten when not", async () => {
  const prefs = memoryPrefs();
  await rememberNumber(prefs, "0971234567", false);
  assert.equal(await readNumber(prefs), "");
  await rememberNumber(prefs, "0971234567", true);
  assert.equal(await readNumber(prefs), "260971234567");
  await rememberNumber(prefs, "0971234567", false);
  assert.equal(prefs.store[GIVING_KEYS.number], undefined);
});

test("Delete my information removes the giving keys too", () => {
  assert.deepEqual(
    keysToRemove([GIVING_KEYS.number, GIVING_KEYS.pending, GIVING_KEYS.history, "upcz.theme"]),
    [GIVING_KEYS.number, GIVING_KEYS.pending, GIVING_KEYS.history],
  );
});

test("cancelling a gift posts to cancel and handles every answer", async () => {
  const { impl, calls } = fakeFetch([
    { status: 200, body: { ...GIFT, status: "void", message: "This gift was cancelled." } },
    { status: 200, body: { ...GIFT, status: "received" } },
    { status: 404, body: { error: "Not found" } },
    new Error("offline"),
    { status: 500, body: null },
  ]);
  const cancelled = await cancelGift(GIFT.token, { fetchImpl: impl, base: BASE });
  assert.equal(cancelled.ok, true);
  assert.equal(cancelled.gift.status, "void");
  assert.equal(calls[0].url, `${BASE}/app/giving/${GIFT.token}/cancel/`);
  assert.equal(calls[0].method, "POST");

  const alreadyPaid = await cancelGift(GIFT.token, { fetchImpl: impl, base: BASE });
  assert.equal(alreadyPaid.ok, true);
  assert.equal(alreadyPaid.gift.status, "received");

  assert.equal((await cancelGift("missing_token_1234", { fetchImpl: impl, base: BASE })).gone, true);
  assert.equal((await cancelGift("../bad", { fetchImpl: impl, base: BASE })).gone, true, "strange token never sent");
  assert.equal(calls.length, 3);

  const offline = await cancelGift(GIFT.token, { fetchImpl: impl, base: BASE });
  assert.equal(offline.ok, false);
  assert.equal(offline.offline, true);
  assert.match(offline.error, /internet connection/);

  const trouble = await cancelGift(GIFT.token, { fetchImpl: impl, base: BASE });
  assert.equal(trouble.ok, false);
  assert.match(trouble.error, /server is having trouble/);
});

test("giving history keeps safe snapshots newest first, without phone numbers, and updates in place", async () => {
  const prefs = memoryPrefs();
  assert.deepEqual(await readHistory(prefs), []);

  const older = {
    ...GIFT,
    token: "tok_older_1111111111",
    reference: "UPCZ-G-OLDER1",
    status: "pending",
    amount: "50.00",
    total: "51.25",
    phone: "260971234567",
    member_phone: "260971234567",
    created_at: "2026-12-10T09:00:00Z",
    received_at: null,
  };
  const newer = {
    ...GIFT,
    token: "tok_newer_2222222222",
    reference: "UPCZ-G-NEWER2",
    status: "received",
    amount: "100.00",
    created_at: "2026-12-13T09:00:00Z",
    received_at: "2026-12-13T09:01:00Z",
  };
  await saveGiftToHistory(prefs, older);
  await saveGiftToHistory(prefs, newer);

  let list = await readHistory(prefs);
  assert.deepEqual(list.map((g) => g.token), ["tok_newer_2222222222", "tok_older_1111111111"]);
  assert.equal(list[1].phone, undefined);
  assert.equal(list[1].member_phone, undefined);
  assert.doesNotMatch(prefs.store[GIVING_KEYS.history], /260971234567/);

  // Updating an existing gift merges in place without duplicating it.
  await saveGiftToHistory(prefs, { token: "tok_older_1111111111", status: "void", message: "This gift was cancelled." });
  list = await readHistory(prefs);
  assert.equal(list.length, 2);
  assert.equal(list[1].status, "void");
  assert.equal(list[1].amount, "50.00");

  // Cap at HISTORY_LIMIT.
  let many = [];
  for (let i = 0; i < HISTORY_LIMIT + 5; i += 1) {
    many = mergeGift(many, {
      ...GIFT,
      token: `tok_${i}`,
      reference: `UPCZ-G-${i}`,
      created_at: new Date(Date.UTC(2026, 0, 1, 0, i)).toISOString(),
      received_at: null,
    });
  }
  assert.equal(many.length, HISTORY_LIMIT);
  assert.equal(many[0].token, `tok_${HISTORY_LIMIT + 4}`);
  assert.equal(giftSnapshot({ ...GIFT, phone: "260970000000" }).phone, undefined);
});

test("refreshHistory checks only gifts that may still change, and summary totals received gifts", async () => {
  const prefs = memoryPrefs();
  await saveGiftToHistory(prefs, { ...GIFT, token: "tok_done_1", status: "received", amount: "100.00" });
  await saveGiftToHistory(prefs, { ...GIFT, token: "tok_void_2", status: "void", amount: "50.00", created_at: "2026-12-14T09:00:00Z", received_at: null });
  await saveGiftToHistory(prefs, { ...GIFT, token: "tok_wait_3", status: "pending", amount: "75.00", created_at: "2026-12-15T09:00:00Z", received_at: null });

  assert.equal(needsRefresh({ token: "tok_wait_3", status: "pending" }), true);
  assert.equal(needsRefresh({ token: "tok_held", status: "held" }), true);
  assert.equal(needsRefresh({ token: "tok_no", status: "no_answer" }), true);
  assert.equal(needsRefresh({ token: "tok_done_1", status: "received" }), false);
  assert.equal(needsRefresh({ token: "tok_void_2", status: "void" }), false);
  assert.equal(needsRefresh({ token: "tok_fail", status: "failed" }), false);

  const { impl, calls } = fakeFetch([
    { status: 200, body: { ...GIFT, token: "tok_wait_3", status: "received", amount: "75.00", received_at: "2026-12-15T09:02:00Z" } },
  ]);
  const res = await refreshHistory(prefs, { fetchImpl: impl, base: BASE });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, `${BASE}/app/giving/tok_wait_3/`);
  assert.equal(res.offline, false);
  assert.equal(res.list.find((g) => g.token === "tok_wait_3").status, "received");

  const sum = historySummary(res.list);
  assert.deepEqual(sum, { receivedCount: 2, receivedTotal: 175 });

  assert.equal(giftStatusMeta("received").tone, "success");
  assert.equal(giftStatusMeta("void").tone, "ink2");
  assert.equal(giftStatusMeta("failed").tone, "red");
  assert.equal(giftStatusMeta("pending").tone, "tint");
});


