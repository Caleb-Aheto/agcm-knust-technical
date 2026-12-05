/* Constitutional role duties (11 roles). The handover tab UI was removed in v1.3.0, but handover notes
   saved before then are still kept in PortalState.handoverNotes and in JSON backups; js/portal/schema.js
   uses these ids to validate them. Keep ids stable. */
export const ROLES = [
  { id: "techhead", name: "Technical Heads", duties: [
    "Serve as overall heads of the AGCM-KNUST Technical Department",
    "Oversee all live sound reinforcement, multitrack recording, and crew deployment",
    "Represent the department at Student Chaplaincy Council (SCC) and leadership meetings"
  ]},
  { id: "vicetech", name: "Vice Technical Head", duties: [
    "Assist the Technical Heads across all departmental setups and meetings",
    "Supervise and coordinate the Console Heads and Recording Heads"
  ]},
  { id: "gensec", name: "General Secretary", duties: [
    "Represent the Technical Heads in their absence",
    "Handle all correspondence (letters, announcements, and invitations)",
    "Keep the database of department members up to date",
    "Draw up the agenda for every meeting with the Technical Heads and keep accurate minutes"
  ]},
  { id: "console", name: "Console Heads", duties: [
    "Oversee the Front-of-House (FOH) console area and mix balance",
    "Be present at all setups and Student Chaplaincy Council (SCC) meetings",
    "Work closely with the Recording Heads to ensure clean multitrack stems"
  ]},
  { id: "recording", name: "Recording Heads", duties: [
    "Record all church services, ministrations, and sermons",
    "Edit and master recorded audio tracks and sermons for Dunamis Pod (Spotify & Telegram)"
  ]},
  { id: "organizing", name: "Organizing Head", duties: [
    "Coordinate conveyance times for department equipment with the ASPs (church transport)",
    "Lead setups for church services and SCC programs",
    "Oversee maintenance and repair of department equipment with the Technical Heads"
  ]},
  { id: "org1", name: "1st Assistant Organizing Head", duties: [
    "Assist the Organizing Head and stand in when absent",
    "Maintain the complete inventory of all department equipment",
    "Track department gadgets at SCC setups and coordinate ASP transport timing"
  ]},
  { id: "org2", name: "2nd Assistant Organizing Head", duties: [
    "Coordinate member attendance and setup duty rosters",
    "Assist the Organizing Head with equipment maintenance and cable repair",
    "Train recruits and members on proper handling of audio equipment"
  ]},
  { id: "treasurer", name: "Treasurer", duties: [
    "Manage the financial welfare of the department and record every transaction",
    "Work with the Welfare Heads on member support",
    "Track high-value department gadgets alongside the Organizing team"
  ]},
  { id: "welfare", name: "Welfare Heads", duties: [
    "Visit and check on department members regularly",
    "Offer counsel and support to members and work with the Treasurer on welfare needs",
    "Keep an updated birthday register for all members"
  ]},
  { id: "prayer", name: "Prayer Secretary", duties: [
    "Lead all department prayer sessions and spiritual preparation",
    "Represent the department at church prayer meetings",
    "Lead prayers before and after department meetings and setups"
  ]}
];
