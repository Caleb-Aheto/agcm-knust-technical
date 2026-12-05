/* =========================================================
   AGCM - KNUST Technical Department Visual Archive
   Single source of truth for gallery.html (rendered by js/pages/gallery.js).
   Add `photo: "assets/photos/filename.webp"` to display real photos with Lightbox zoom.
   `icon` is a symbol name from assets/icons/ui-v1.svg (e.g. "mic"), shown when there is no photo.
   ARCHIVED (Phase 2 Batch B): the gallery is hidden until real photos exist. vercel.json redirects
   /gallery.html to /. To bring it back: remove that redirect, re-add the nav link and sitemap entry,
   add /gallery.html, /js/pages/gallery.js and /data/content/gallery.js to PRECACHE in sw.js (bump VERSION),
   and remove the gallery exemption in scripts/check-release.mjs.
   ========================================================= */
export const GALLERY_ITEMS = [
  { cat: "FOH & Console",     venue: "Sunday Worship Services", icon: "sliders-vertical", title: "Front-of-House Mixing & Console Desk",   desc: "Live Front-of-House sound reinforcement, vocal clarity, and stage monitor mixing during Sunday morning services.", photo: "" },
  { cat: "Campus Venues",     venue: "KNUST Great Hall",        icon: "volume-2", title: "Main Sanctuary PA & Subwoofer Deployment", desc: "Full-range loudspeaker deployment, time-aligned delay fills, and acoustic coverage for flagship services.", photo: "" },
  { cat: "Campus Venues",     venue: "Midweek Fellowship",      icon: "mic", title: "Thursday Evening Service Setup",           desc: "Rapid-deployment FOH rig, stage snake patching, and vocal microphone setup for midweek fellowship.", photo: "" },
  { cat: "Ministry & Events", venue: "Annual Productions",      icon: "drama", title: "Feast of Talents & Anointed Theatre",      desc: "Multi-mic wireless drama, choir, and live band audio engineering for AGCM KNUST outreach productions.", photo: "" },
  { cat: "FOH & Console",     venue: "Post-Production",         icon: "headphones", title: "Multitrack Recording & Broadcast Mastering",desc: "Live multitrack stem capture, sermon editing, and loudness mastering for Dunamis Pod on Spotify and Telegram.", photo: "" },
  { cat: "Crew & Setup",      venue: "Campus-Wide Operations",  icon: "wrench", title: "Technical Crew & Equipment Conveyance",    desc: "Department members coordinating safe equipment transport, cable management, stage patching, and post-service strike.", photo: "" }
];
