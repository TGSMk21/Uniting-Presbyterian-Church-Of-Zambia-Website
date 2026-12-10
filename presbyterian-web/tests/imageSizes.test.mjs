// Responsive image attributes for public <img> tags (T11). Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";

import { imgSizeProps } from "../Utilities/imageSizes.mjs";
import { pageFields } from "../Utilities/pageContent.mjs";
import { branchSlides, nationalSlides } from "../Utilities/heroSlides.mjs";
import { activityItem, projectItem } from "../Utilities/projectItems.mjs";

test("imgSizeProps returns srcSet and sizes when srcset is non-empty", () => {
  const srcset = "https://cdn.example/a_1600_480.webp 480w, https://cdn.example/a_1600.webp 1600w";
  assert.deepEqual(imgSizeProps(srcset, "100vw"), {
    srcSet: srcset,
    sizes: "100vw",
  });
});

test("imgSizeProps returns an empty object when srcset is missing or blank", () => {
  assert.deepEqual(imgSizeProps("", "100vw"), {});
  assert.deepEqual(imgSizeProps(null, "100vw"), {});
  assert.deepEqual(imgSizeProps(undefined, "100vw"), {});
  assert.deepEqual(imgSizeProps("   ", "100vw"), {});
});

test("pageFields and heroSlides pass image srcsets through and leave defaults empty", () => {
  const ss = "https://cdn.example/h_2000_480.webp 480w, https://cdn.example/h_2000.webp 2000w";
  const nat = pageFields("national", "home", {
    hero_image: "https://cdn.example/h_2000.webp",
    hero_image_srcset: ss,
    youth_image_srcset: "should-be-ignored-without-youth-image",
  });
  assert.equal(nat.hero_image_srcset, ss);
  assert.equal(nat.youth_image_srcset, "");
  assert.equal(nationalSlides(nat)[0].imageSrcset, ss);

  const br = pageFields("branch", "home", {
    hero_image: "https://cdn.example/h_2000.webp",
    hero_image_srcset: ss,
    slide2_image: "https://cdn.example/s2.webp",
  });
  const slides = branchSlides(br, { hasServices: false });
  assert.equal(slides[0].imageSrcset, ss);
  assert.equal(slides[1].imageSrcset, "");
});

test("projectItem and activityItem keep photo srcset, thumb, and coverSrcset", () => {
  const ss = "https://cdn.example/p_1600_480.webp 480w, https://cdn.example/p_1600.webp 1600w";
  const thumb = "https://cdn.example/p_1600_480.webp";
  const proj = projectItem({
    id: 1, title: "Roof", status: "ONGOING", progress: 20, description: "Desc", start_date: "2026-01-01",
    photos: [{ id: 10, url: "https://cdn.example/p_1600.webp", srcset: ss, thumb }],
  });
  assert.equal(proj.coverSrcset, ss);
  assert.equal(proj.photos[0].srcset, ss);
  assert.equal(proj.photos[0].thumb, thumb);

  const act = activityItem({
    id: 2, title: "Camp", date: "2026-12-20", start_time: "09:00", end_time: "12:00",
    location: "", details: "", photos: [{ id: 11, url: "https://cdn.example/old.webp" }],
  });
  assert.equal(act.coverSrcset, "");
  assert.equal(act.photos[0].srcset, "");
  assert.equal(act.photos[0].thumb, "");
});
