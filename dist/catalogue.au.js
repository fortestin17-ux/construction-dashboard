// Australian construction compliance reference data — v1.0-1
// White Card, SWMS templates, equipment inspection intervals, PPE, tickets.
window.AU_BUILD = {
  // Mandatory credentials for workers on commercial construction sites in Australia
  CREDENTIALS: [
    { code:'WHITE_CARD',    name:'White Card (CPCCWHS1001)',           validity_years:null, mandatory:true,  desc:'General construction induction — once, no expiry.' },
    { code:'FIRST_AID',     name:'First Aid HLTAID011',                validity_years:3,    mandatory:false, desc:'3-year validity, CPR annually.' },
    { code:'CPR',           name:'CPR HLTAID009',                      validity_years:1,    mandatory:false, desc:'Annual refresh.' },
    { code:'EWP_YELLOW',    name:'Elevated Work Platform <11m',        validity_years:5,    mandatory:false, desc:'Yellow Card for boom lifts under 11m.' },
    { code:'EWP_LICENCE',   name:'EWP licence (WP) — High Risk',       validity_years:5,    mandatory:false, desc:'HRW licence for boom lift >11m.' },
    { code:'FORKLIFT',      name:'Forklift LF (High Risk Work)',       validity_years:5,    mandatory:false, desc:'HRW licence for forklift truck.' },
    { code:'WORKING_HEIGHTS',name:'Working at Heights RIIWHS204E',     validity_years:3,    mandatory:false, desc:'Required if work ≥2m from ground.' },
    { code:'CONFINED_SPACE',name:'Confined Space Entry RIIWHS202E',    validity_years:3,    mandatory:false, desc:'Required for confined space work.' },
    { code:'RIGGING_BASIC', name:'Basic Rigging DG (High Risk Work)',  validity_years:5,    mandatory:false },
    { code:'SCAFFOLD_BASIC',name:'Basic Scaffolding SB (High Risk Work)',validity_years:5,  mandatory:false },
    { code:'CRANE_C2',      name:'Non-Slewing Crane C2',               validity_years:5,    mandatory:false },
    { code:'TRAFFIC_CONTROL',name:'Traffic Control (Blue Card)',       validity_years:3,    mandatory:false, desc:'Required for site traffic controllers.' },
    { code:'ASBESTOS_AWARE',name:'Asbestos Awareness',                 validity_years:5,    mandatory:false },
    { code:'POLICE_CHECK',  name:'Police Check',                       validity_years:2,    mandatory:false }
  ],
  // Common Safe Work Method Statements (SWMS) categories for high-risk construction work (NSW Code of Practice)
  SWMS_CATEGORIES: [
    'Working at heights >2m',
    'Working in confined space',
    'Demolition work',
    'Disturbing asbestos',
    'Powered mobile plant operation',
    'Electrical work near energised installations',
    'Hot work (welding/grinding/cutting)',
    'Excavation deeper than 1.5m',
    'Work on/near pressurised gas/water lines',
    'Tilt-up / precast concrete erection',
    'Work in/near traffic corridors',
    'Scaffolding erection/dismantling'
  ],
  // Equipment categories with recommended inspection intervals (days)
  EQUIPMENT_TYPES: [
    { type:'Scaffold',            interval_days:7,   desc:'Weekly inspection + after modification.' },
    { type:'EWP (Scissor/Boom)',  interval_days:30,  desc:'Monthly thorough inspection + 10-yearly major.' },
    { type:'Mobile Crane',        interval_days:30,  desc:'Monthly inspection; annual third-party.' },
    { type:'Forklift',            interval_days:30,  desc:'Pre-shift + monthly inspection.' },
    { type:'Harness/Fall arrest', interval_days:180, desc:'6-monthly inspection by competent person.' },
    { type:'Ladder',              interval_days:90,  desc:'Quarterly inspection.' },
    { type:'Power tool (electric)',interval_days:90, desc:'Test & tag quarterly (construction).' },
    { type:'Portable RCD',        interval_days:30,  desc:'Monthly push-button test.' },
    { type:'Fire extinguisher',   interval_days:180, desc:'6-monthly inspection, 5-yearly service.' },
    { type:'First Aid Kit',       interval_days:90,  desc:'Quarterly stock check.' }
  ]
};
window.AU_BUILD_CRED_INDEX = Object.fromEntries(window.AU_BUILD.CREDENTIALS.map(c => [c.code, c]));
