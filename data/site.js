/* =========================================================
   AGCM - KNUST site identity, contact details & portal privacy-screen settings
   contactEmail is the ONE place the department address lives in code: js/layout.js (footer) and
   js/pages/home.js (leadership contact, setup request) read it from here. The <noscript> footer
   fallbacks in the HTML pages repeat it as plain text; scripts/check-html.mjs fails if any mailto:
   in a page or script differs from this value.
   ========================================================= */
export const SITE = {
  // Shared-device PRIVACY SCREEN — not access control. This hash and every
  // file in this repo are public, so anything behind the screen is readable
  // by anyone. Rotate: hash the code trimmed + lowercased (see README).
  accessGate: {
    enabled: true,
    passcodeHash: "96a28432f93142b0bb0f20db048e895f8ee510128dd9a0101b65be39588ef575",
    sessionTtlMs: 12 * 60 * 60 * 1000,
    hint: "This screen keeps the workspace hidden on shared booth devices. It is not a security lock — all portal content is public."
  },
  siteUrl: "https://agcm-knust-technical.vercel.app",
  departmentName: "AGCM - KNUST Technical Department",
  contactEmail: "agcmtechnicaldepartment2021@gmail.com",
  setupRequestSubject: "AGCM Technical Department - Event Setup Request"
};
