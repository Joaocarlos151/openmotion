(() => {
  const { duration, turns, captions, cta } = window.adTiming;
  const timeline = gsap.timeline({ paused: true });
  const counters = gsap.utils.toArray(".pagination span");

  timeline.fromTo(".book-stage", { y: 18, opacity: 0.55 }, {
    y: 0, opacity: 1, duration: 0.55, ease: "power2.out",
  }, 0);
  timeline.set(counters.slice(1), { opacity: 0 }, 0);
  turns.forEach(({ start, duration: seconds }, index) => {
    const leaf = document.getElementById("leaf-" + index);
    const shade = leaf.querySelectorAll(".fold-shade");
    const center = start + seconds / 2;
    timeline.set(leaf, { z: turns.length - index }, 0);
    timeline.set(leaf, { z: turns.length + index + 1 }, center);
    timeline.to(leaf, { rotationY: -180, duration: seconds, ease: "power2.inOut" }, start);
    timeline.to(shade, { opacity: 0.95, duration: seconds / 2, ease: "sine.inOut" }, start);
    timeline.to(shade, { opacity: 0, duration: seconds / 2, ease: "sine.inOut" }, center);
    timeline.to(counters[index], { opacity: 0, duration: 0.16 }, center - 0.08);
    timeline.to(counters[index + 1], { opacity: 1, duration: 0.16 }, center - 0.08);
  });

  captions.forEach(({ start, end, words }, index) => {
    const caption = document.getElementById("caption-" + index);
    if (words) {
      timeline.set(caption, { opacity: 1 }, start);
      timeline.set(caption, { opacity: 0 }, end);
      const spans = caption.querySelectorAll(".caption-word");
      words.forEach((word, index) => {
        timeline.set(spans[index], { color: "var(--caption)" }, word.start);
        timeline.set(spans[index], { color: "#fff6d2" }, word.end);
      });
      return;
    }
    const selector = caption;
    const fade = Math.min(0.19, (end - start) / 3);
    timeline.fromTo(selector, { opacity: 0, y: 16, scale: 0.94 }, {
      opacity: 1, y: 0, scale: 1, duration: fade, ease: "power2.out",
    }, start);
    timeline.to(selector, { opacity: 0, y: -8, duration: fade }, end - fade);
  });

  const reveal = Math.min(0.55, (duration - cta.start) * 0.55);
  timeline.fromTo(".cta", { opacity: 0, y: 20 }, {
    opacity: 1, y: 0, duration: reveal, ease: "power2.out",
  }, cta.start);
  timeline.fromTo(".cta-action", { opacity: 0, y: 18 }, {
    opacity: 1, y: 0, duration: reveal, ease: "power2.out",
  }, cta.start + reveal * 0.35);

  timeline.to({}, { duration: 0.001 }, duration - 0.001);
  window.__timelines = window.__timelines || {};
  window.__timelines.ad = timeline;
})();
