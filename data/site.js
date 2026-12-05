/* =========================================================
   AGCM - KNUST site identity & portal privacy-screen settings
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
  departmentName: "AGCM - KNUST Technical Department"
};
