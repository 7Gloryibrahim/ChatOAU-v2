export type LocationCategory =
  | 'academic'
  | 'admin'
  | 'hostel'
  | 'student_life'
  | 'health_safety'
  | 'gate_transport';

export interface CampusLocation {
  id: string;
  name: string;
  shortName: string;
  aliases: string[];
  category: LocationCategory;
  zone: string;
  x: number; // 0 - 1000 map coordinate
  y: number; // 0 - 700 map coordinate
  description: string;
  hours: string;
  services: string[];
  shuttleAccess: boolean;
  landmarkTip: string;
  imageUrl?: string;
}

export interface CampusEdge {
  from: string;
  to: string;
  distanceMeters: number;
  corridorName: string;
  coveredWalkway?: boolean;
  shuttleRoute?: boolean;
}

export interface RouteStep {
  instruction: string;
  corridor: string;
  fromName: string;
  toName: string;
  distanceMeters: number;
  walkMinutes: number;
  landmarkHint: string;
}

export interface GpsOriginInfo {
  lat: number;
  lng: number;
  nearestLandmarkId: string;
  nearestLandmarkName: string;
  distanceToNearestMeters: number;
  isOffCampus: boolean;
}

export interface ComputedRoute {
  from: CampusLocation;
  to: CampusLocation;
  totalDistanceMeters: number;
  estimatedWalkMinutes: number;
  shuttleSuggested: boolean;
  shuttleNote: string;
  pathIds: string[];
  steps: RouteStep[];
  gpsOrigin?: GpsOriginInfo;
}

export const CATEGORY_LABELS: Record<LocationCategory, string> = {
  academic: 'Academic & Faculties',
  admin: 'Administration',
  hostel: 'Halls of Residence',
  student_life: 'Student Life & Dining',
  health_safety: 'Health & Security',
  gate_transport: 'Gates & Transport',
};

export const CAMPUS_LOCATIONS: CampusLocation[] = [
  {
    id: 'campus-gate',
    name: 'OAU Main Campus Gate (Road 1)',
    shortName: 'Main Gate',
    aliases: ['gate', 'main gate', 'campus gate', 'entrance', 'road 1', 'mayfair gate'],
    category: 'gate_transport',
    zone: 'Southern Entrance',
    x: 500,
    y: 650,
    description:
      'Primary entrance to Obafemi Awolowo University along the Ife-Ede corridor. Hub for Town-Gown buses, internal campus shuttles, and banking area.',
    hours: '24/7 Access (Security Checks Active)',
    services: ['Town-Gown Buses', 'Campus Shuttle Terminal', 'Transport Ticket Booths (₦100 / ₦200)', 'Security Post'],
    shuttleAccess: true,
    landmarkTip: 'Look for the iconic OAU entrance arch, ticket booths, and shuttle queue beside the security post.',
  },
  {
    id: 'banking-area',
    name: 'Campus Banking Area & ATMs',
    shortName: 'Banking Area',
    aliases: ['bank', 'atms', 'access bank', 'uba', 'gtbank', 'zenith', 'first bank'],
    category: 'student_life',
    zone: 'Road 1 South',
    x: 555,
    y: 590,
    description:
      'Cluster of commercial bank branches and 24-hour ATM galleries just inside the Main Gate along Road 1.',
    hours: 'Mon–Fri, 8:00 AM – 4:00 PM (ATMs 24/7)',
    services: ['ATMs', 'School Fees Teller Desk', 'Student Account Support'],
    shuttleAccess: true,
    landmarkTip: 'First turn on the right as you head up Road 1 from the Main Gate.',
  },
  {
    id: 'road1-junction',
    name: 'Road 1 & Sports Axis Junction',
    shortName: 'Road 1 Junction',
    aliases: ['dam junction', 'sports junction', 'road 1 middle'],
    category: 'gate_transport',
    zone: 'Road 1 Corridor',
    x: 500,
    y: 530,
    description:
      'Central intersection on Road 1 linking the Main Gate to the Sports Complex, Central Market, and Student Union Building.',
    hours: '24/7 Thoroughfare',
    services: ['Shuttle Stop', 'Junction Drop-off'],
    shuttleAccess: true,
    landmarkTip: 'A wide tree-lined avenue where shuttles branch toward SUB or Sports Complex.',
  },
  {
    id: 'sports-complex',
    name: 'OAU Sports Complex & Stadium',
    shortName: 'Sports Complex',
    aliases: ['stadium', 'sports centre', 'gym', 'pitch', 'tennis court'],
    category: 'student_life',
    zone: 'Southeast Campus',
    x: 695,
    y: 505,
    description:
      'Main athletic stadium, indoor sports hall, basketball courts, and tracks used for university games, training, and physical fitness.',
    hours: 'Daily, 6:00 AM – 8:00 PM',
    services: ['Main Bowl Pitch', 'Indoor Sports Hall', 'Track & Field', 'Tennis & Basketball Courts'],
    shuttleAccess: true,
    landmarkTip: 'Turn east at the Road 1 Junction toward the floodlit stadium stands.',
  },
  {
    id: 'central-market',
    name: 'OAU Central Market',
    shortName: 'Central Market',
    aliases: ['market', 'campus market', 'provision shops', 'tailors'],
    category: 'student_life',
    zone: 'Central-East',
    x: 620,
    y: 445,
    description:
      'Bustling student marketplace offering groceries, textbooks, stationery, printing shops, phone repairs, and everyday essentials.',
    hours: 'Mon–Sat, 7:30 AM – 7:30 PM',
    services: ['Groceries & Provisions', 'Printing & Photocopy', 'Bookshops', 'Tailoring'],
    shuttleAccess: true,
    landmarkTip: 'Just south-east of SUB and directly south of the Health Centre road.',
  },
  {
    id: 'health-centre',
    name: 'University Health Centre',
    shortName: 'Health Centre',
    aliases: ['clinic', 'medical centre', 'hospital', 'medical clearance', 'sick bay', 'unicare'],
    category: 'health_safety',
    zone: 'Central-East',
    x: 705,
    y: 380,
    description:
      '24-hour campus medical facility handling student consultations, emergency care, laboratory tests, and mandatory fresher medical screening.',
    hours: '24/7 Emergency (Outpatient 8:00 AM – 4:00 PM)',
    services: ['Fresher Medical Clearance', '24/7 Emergency', 'Pharmacy', 'Laboratory & Immunization'],
    shuttleAccess: true,
    landmarkTip: 'East of SUB along the Health Centre road, opposite the market approach.',
  },
  {
    id: 'sub',
    name: 'Student Union Building (SUB)',
    shortName: 'SUB',
    aliases: ['student union', 'sub', 'ken saro wiwa', 'butteries', 'sub car park'],
    category: 'student_life',
    zone: 'Central Hub',
    x: 525,
    y: 400,
    description:
      'Heart of OAU student activism, shuttle transit, photocopy centres, cybercafés, student union secretariat, and evening hangout spots.',
    hours: 'Daily, 6:30 AM – 10:00 PM',
    services: ['Main Shuttle Park (Ticket Boarding)', 'Transport Ticket Stands', 'Photocopy & Printing', 'Student Union Secretariat'],
    shuttleAccess: true,
    landmarkTip: 'Central transit roundabout directly below Spider Building and beside New Buka. Grab ₦100/₦200 tickets before boarding.',
  },
  {
    id: 'new-buka',
    name: 'New Buka (Student Dining Hub)',
    shortName: 'New Buka',
    aliases: ['buka', 'cafeteria', 'food', 'dining', 'bukateria'],
    category: 'student_life',
    zone: 'Central-West Dining',
    x: 410,
    y: 425,
    description:
      'OAU’s famous open-air and stall dining hub serving affordable Nigerian meals, swallow, rice, snacks, and drinks from morning till night.',
    hours: 'Daily, 7:00 AM – 9:30 PM',
    services: ['Student Meals & Restaurants', 'Takeaway Spots', 'Soft Drinks & Pastries'],
    shuttleAccess: false,
    landmarkTip: 'A short 3-minute walk west from SUB toward ETF and Awo Hall.',
  },
  {
    id: 'dsa',
    name: 'Division of Student Affairs (DSA)',
    shortName: 'DSA',
    aliases: ['student affairs', 'dsa', 'hostel allocation', 'nysc mobilisation'],
    category: 'admin',
    zone: 'Central Admin',
    x: 550,
    y: 338,
    description:
      'Key administrative office overseeing student welfare, hall accommodation records, clubs/societies registration, and NYSC mobilization.',
    hours: 'Mon–Fri, 8:00 AM – 4:00 PM',
    services: ['Hostel Accommodation Issues', 'Student ID & Welfare', 'NYSC Clearance', 'Club Registration'],
    shuttleAccess: true,
    landmarkTip: 'Situated along the incline linking SUB up to the Spider Building.',
  },
  {
    id: 'spider-building',
    name: 'Senate & Secretariat ("Spider Building")',
    shortName: 'Spider Building',
    aliases: ['spider', 'senate', 'secretariat', 'exams and records', 'registrar', 'bursary', 'vc office'],
    category: 'admin',
    zone: 'Academic Core',
    x: 500,
    y: 265,
    description:
      'Iconic elevated brutalist landmark housing the Senate Chamber, Vice-Chancellor’s Office, Registrar, Bursary, and Exams & Records.',
    hours: 'Mon–Fri, 8:00 AM – 4:00 PM',
    services: ['Exams & Records', 'Academic Transcripts', 'Bursary & Fees Verification', 'Registrar Office'],
    shuttleAccess: true,
    landmarkTip: 'Distinctive white concrete V-pillars with covered walkways radiating beneath it.',
    imageUrl: '/src/assets/images/oau_spider_building_1797028473996.jpg',
  },
  {
    id: 'oduduwa-hall',
    name: 'Oduduwa Hall & Amphitheatre',
    shortName: 'Oduduwa Hall',
    aliases: ['amphi', 'amphitheatre', 'oduduwa', 'convocation hall', 'pit theatre'],
    category: 'academic',
    zone: 'Academic Core',
    x: 420,
    y: 290,
    description:
      'Grand ceremonial hall and open-air Amphitheatre famous for convocation ceremonies, cultural performances, matriculation, and major lectures.',
    hours: 'Events & Lectures, 7:00 AM – 8:00 PM',
    services: ['Main Auditorium', 'Open Amphitheatre', 'Matriculation & Convocation Venue'],
    shuttleAccess: true,
    landmarkTip: 'Sweeping cantilevered concrete roof immediately west of the Spider Building.',
    imageUrl: '/src/assets/images/oau_oduduwa_hall_1797028474080.jpg',
  },
  {
    id: 'library',
    name: 'Hezekiah Oluwasanmi Library (H.O.L.)',
    shortName: 'H.O.L. Library',
    aliases: ['library', 'hol', 'hezekiah', 'main library', 'reading room'],
    category: 'academic',
    zone: 'Academic Core North',
    x: 500,
    y: 192,
    description:
      'Central university research library with multi-floor reading halls, reference archives, e-library terminals, and extended exam-season hours.',
    hours: 'Mon–Fri 8:00 AM – 10:00 PM · Sat 8:00 AM – 4:00 PM',
    services: ['Library Card Registration', 'Quiet Study Floors', 'E-Library & Journals', 'Past Questions Archive'],
    shuttleAccess: false,
    landmarkTip: 'Directly north of Spider Building across the landscaped central quadrangle.',
    imageUrl: '/src/assets/images/oau_library_quad_1797028474364.jpg',
  },
  {
    id: 'odlt-cluster',
    name: 'ODLT, BOO & Audio-Visual Quadrangle',
    shortName: 'ODLT / BOO',
    aliases: ['odlt', 'boo', 'bco', 'audio visual', 'first year lectures', '100 level classes'],
    category: 'academic',
    zone: 'Academic Core',
    x: 455,
    y: 235,
    description:
      'Cluster of large lecture theatres (ODLT, BOO A/B/C) hosting 100-level general courses, GST lectures, and large faculty classes.',
    hours: 'Mon–Sat, 7:00 AM – 7:00 PM',
    services: ['Large Lecture Theatres', '100L GST & General Courses'],
    shuttleAccess: false,
    landmarkTip: 'Tucked between Oduduwa Hall and the main library quadrangle.',
  },
  {
    id: 'ajose-lt',
    name: 'Ajose Lecture Theatre',
    shortName: 'Ajose LT',
    aliases: ['ajose', 'ajose theatre', 'chemistry lecture'],
    category: 'academic',
    zone: 'Academic Core East',
    x: 580,
    y: 278,
    description:
      'Popular large amphitheatre-style lecture venue between Spider Building and White House used for science and general electives.',
    hours: 'Mon–Sat, 7:00 AM – 7:00 PM',
    services: ['Large Lecture Hall', 'Exam Venue'],
    shuttleAccess: false,
    landmarkTip: 'Walk east along the covered walkway from Spider toward White House.',
  },
  {
    id: 'white-house',
    name: 'White House (Faculty of Science)',
    shortName: 'White House',
    aliases: ['white house', 'science', 'faculty of science', 'physics', 'chemistry', 'maths'],
    category: 'academic',
    zone: 'Science & Tech Wing',
    x: 645,
    y: 232,
    description:
      'Sprawling white modernist complex housing the Faculty of Science: Physics, Chemistry, Mathematics, Biochemistry, Microbiology, and Zoology.',
    hours: 'Mon–Fri, 7:30 AM – 6:30 PM',
    services: ['Science Laboratories', 'Faculty Dean Office', 'Departmental Boards', 'Lecture Rooms'],
    shuttleAccess: true,
    landmarkTip: 'Bright white multi-wing building east of Spider and Ajose LT.',
  },
  {
    id: 'faculty-tech',
    name: 'Faculty of Technology',
    shortName: 'Faculty of Tech',
    aliases: ['tech', 'engineering', 'computer science', 'civil', 'mechanical', 'electrical', 'chemical eng'],
    category: 'academic',
    zone: 'Northeast Academic Wing',
    x: 680,
    y: 150,
    description:
      'Home to OAU’s engineering and computing departments including Computer Science & Engineering, Civil, Mechanical, Electronic & Electrical, and Chemical Engineering.',
    hours: 'Mon–Fri, 7:30 AM – 7:00 PM',
    services: ['Engineering Labs & Workshops', 'Tech Lecture Theatres', 'Deanery & Clearance'],
    shuttleAccess: true,
    landmarkTip: 'Follow the main road north-east past White House toward Computer Buildings.',
  },
  {
    id: 'intecu-ict',
    name: 'INTECU & Computer Buildings',
    shortName: 'INTECU / ICT',
    aliases: ['ict', 'intecu', 'computer building', 'cbt', 'eportal support', 'id card capture'],
    category: 'admin',
    zone: 'Northeast Academic Wing',
    x: 575,
    y: 138,
    description:
      'Information Technology and Communications Unit managing campus Wi-Fi, ePortal technical support, CBT exams, and student ID capture.',
    hours: 'Mon–Fri, 8:00 AM – 4:00 PM',
    services: ['ePortal Password Reset', 'Campus Wi-Fi Registration', 'CBT Centre', 'ID Card Capture'],
    shuttleAccess: true,
    landmarkTip: 'North of H.O.L. Library, right beside the Computer Science wing.',
  },
  {
    id: 'faculty-arts',
    name: 'Humanities & Social Sciences Blocks',
    shortName: 'Humanities / Arts',
    aliases: ['arts', 'humanities', 'social sciences', 'economics', 'english', 'history', 'philosophy'],
    category: 'academic',
    zone: 'Northwest Academic Wing',
    x: 395,
    y: 195,
    description:
      'Interconnected quadrangles housing Faculty of Arts, Faculty of Social Sciences, and Faculty of Education classrooms and seminar rooms.',
    hours: 'Mon–Fri, 7:30 AM – 6:30 PM',
    services: ['Arts & Humanities Lecture Rooms', 'Social Sciences Deanery', 'Education Block'],
    shuttleAccess: false,
    landmarkTip: 'Directly northwest of Oduduwa Hall and west of H.O.L. Library.',
  },
  {
    id: 'faculty-law',
    name: 'Faculty of Law & Moot Court',
    shortName: 'Faculty of Law',
    aliases: ['law', 'moot court', 'ifesanmi', 'law library'],
    category: 'academic',
    zone: 'Northwest Academic Wing',
    x: 445,
    y: 132,
    description:
      'Dedicated legal studies complex featuring lecture halls, Law Library, and Moot Court chamber.',
    hours: 'Mon–Fri, 8:00 AM – 6:00 PM',
    services: ['Law Library', 'Moot Court', 'Law Faculty Office'],
    shuttleAccess: false,
    landmarkTip: 'North of the Humanities courtyard and northwest of H.O.L. Library.',
  },
  {
    id: 'faculty-edm',
    name: 'Faculty of Environmental Design (EDM)',
    shortName: 'EDM',
    aliases: ['edm', 'architecture', 'estate management', 'urban planning', 'fine arts'],
    category: 'academic',
    zone: 'West Academic Wing',
    x: 335,
    y: 245,
    description:
      'Studios and workshops for Architecture, Urban & Regional Planning, Estate Management, Building, Quantity Surveying, and Fine & Applied Arts.',
    hours: 'Mon–Fri, 7:30 AM – 8:00 PM (Studios later)',
    services: ['Architecture Studios', 'Exhibition Courtyard', 'Fine Arts Workshops'],
    shuttleAccess: false,
    landmarkTip: 'West of Oduduwa Hall along the footpath leading down toward Fajuyi Hall.',
  },
  {
    id: 'college-health-sciences',
    name: 'College of Health Sciences & Pharmacy',
    shortName: 'Health Sciences',
    aliases: ['medicine', 'pharmacy', 'nursing', 'anatomy', 'dentistry', 'basic medical'],
    category: 'academic',
    zone: 'Far Northeast Campus',
    x: 745,
    y: 95,
    description:
      'Pre-clinical and pharmaceutical sciences complex hosting Medicine, Dentistry, Nursing, Medical Rehabilitation, and Pharmacy.',
    hours: 'Mon–Fri, 8:00 AM – 6:00 PM',
    services: ['Anatomy & Physiology Labs', 'Pharmacy Wing', 'Medical Library'],
    shuttleAccess: true,
    landmarkTip: 'Take a campus shuttle past Faculty of Technology toward the northern medical ring.',
  },
  {
    id: 'fajuyi-hall',
    name: 'Adekunle Fajuyi Hall',
    shortName: 'Fajuyi Hall',
    aliases: ['faj', 'fajuyi', 'adekule fajuyi', 'male hostel'],
    category: 'hostel',
    zone: 'Hostel Zone North',
    x: 215,
    y: 270,
    description:
      'Historic male undergraduate hall of residence known for its lively courtyard blocks, proximity to EDM/Oduduwa Hall, and active student culture.',
    hours: '24/7 Resident Access (Visitors till 8:00 PM)',
    services: ['Hall Porter Lodge', 'Reading Room', 'Buka & Provision Kiosks'],
    shuttleAccess: true,
    landmarkTip: 'Follow the west path from Oduduwa Hall and EDM down toward the hostel avenue.',
  },
  {
    id: 'moremi-hall',
    name: 'Moremi Hall',
    shortName: 'Moremi Hall',
    aliases: ['moremi', 'female hostel', 'moremi hall'],
    category: 'hostel',
    zone: 'Hostel Zone Central',
    x: 320,
    y: 332,
    description:
      'Major female undergraduate hall centrally placed within easy walking distance of Oduduwa Hall, SUB, and New Buka.',
    hours: '24/7 Resident Access (Strict Porter Gate)',
    services: ['Porter Lodge', 'Female Resident Blocks', 'Laundry & Mini Mart'],
    shuttleAccess: true,
    landmarkTip: 'Sits between Fajuyi Hall and Awo Hall along the central hostel spine.',
  },
  {
    id: 'alumni-akintola',
    name: 'Alumni & Ladoke Akintola Halls',
    shortName: 'Alumni / Akintola',
    aliases: ['alumni', 'akintola', 'ladoke akintola'],
    category: 'hostel',
    zone: 'Hostel Zone Central',
    x: 375,
    y: 365,
    description:
      'Adjacent female halls of residence offering quick 4-minute access to New Buka, SUB, and the Academic Core.',
    hours: '24/7 Resident Access',
    services: ['Porter Lodges', 'Study Rooms', 'Quick Walk to SUB'],
    shuttleAccess: false,
    landmarkTip: 'Directly northwest of New Buka along the paved pedestrian spine.',
  },
  {
    id: 'awo-hall',
    name: 'Obafemi Awolowo Hall ("Awo")',
    shortName: 'Awo Hall',
    aliases: ['awo', 'awo hall', 'awolowo hall', 'arozona'],
    category: 'hostel',
    zone: 'Hostel Zone West',
    x: 230,
    y: 390,
    description:
      'One of OAU’s largest and most vibrant male halls of residence, famed for spirited hall traditions, evening food stalls, and sports.',
    hours: '24/7 Resident Access',
    services: ['Awo Cafe & Stalls', 'Porter Lodge', 'Common Room'],
    shuttleAccess: true,
    landmarkTip: 'Southwest of Moremi Hall and straight west from New Buka.',
  },
  {
    id: 'angola-mozambique',
    name: 'Angola & Mozambique Halls',
    shortName: 'Angola / Moz',
    aliases: ['angola', 'mozambique', 'moz', 'fresher hostel'],
    category: 'hostel',
    zone: 'Hostel Zone Far West',
    x: 125,
    y: 430,
    description:
      'Popular fresher-friendly halls (Angola for males, Mozambique for females) located along the western ring with shuttles to Academic Core.',
    hours: '24/7 Resident Access',
    services: ['Fresher Blocks', 'Hall Kiosks', 'Shuttle Turnaround'],
    shuttleAccess: true,
    landmarkTip: 'West past Awo Hall along the perimeter hostel road.',
  },
  {
    id: 'etf-hall',
    name: 'ETF Hall',
    shortName: 'ETF Hall',
    aliases: ['etf', 'education trust fund hall'],
    category: 'hostel',
    zone: 'Hostel Zone South',
    x: 300,
    y: 475,
    description:
      'Undergraduate residence hall situated south of New Buka and Awo Hall along the western campus link road.',
    hours: '24/7 Resident Access',
    services: ['Porter Lodge', 'Courtyard Parking'],
    shuttleAccess: true,
    landmarkTip: 'South of New Buka along the paved road connecting Road 1 toward Awo.',
  },
  {
    id: 'pg-hall',
    name: 'Muritala Muhammed Postgraduate Hall (PG Hall)',
    shortName: 'PG Hall',
    aliases: ['pg hall', 'postgraduate hall', 'muritala muhammed', 'pg hostel'],
    category: 'hostel',
    zone: 'Hostel Zone Northwest',
    x: 155,
    y: 195,
    description:
      'Quiet postgraduate hall of residence located northwest of Fajuyi Hall near Works & Maintenance.',
    hours: '24/7 Resident Access',
    services: ['Postgraduate Apartments', 'Reading Rooms', 'Parking Courtyard'],
    shuttleAccess: true,
    landmarkTip: 'Continue north past Fajuyi Hall toward the Maintenance and Ede Road corridor.',
  },
  {
    id: 'religious-centre',
    name: 'OAU Religious Ground (Chapels & Central Mosque)',
    shortName: 'Religious Ground',
    aliases: ['mosque', 'chapel', 'church', 'all souls', 'chapel of light', 'central mosque', 'religious'],
    category: 'student_life',
    zone: 'East Campus',
    x: 760,
    y: 430,
    description:
      'Interfaith campus worship complex housing All Souls’ Chapel, Chapel of Light, Our Lady of Perpetual Light Catholic Chaplaincy, and OAU Central Mosque.',
    hours: 'Daily Worship & Fellowship Hours',
    services: ['Central Mosque', 'Protestant & Catholic Chapels', 'Fellowship Spaces'],
    shuttleAccess: true,
    landmarkTip: 'East of OAU Central Market along the Religious Ground road.',
  },
  {
    id: 'conference-centre',
    name: 'OAU Conference Centre & Guest Houses',
    shortName: 'Conference Centre',
    aliases: ['conference', 'guest house', 'alumni centre', 'hotel'],
    category: 'student_life',
    zone: 'Northeast Academic Wing',
    x: 785,
    y: 205,
    description:
      'University hospitality and events venue hosting academic conferences, visiting scholars, seminars, and lodging.',
    hours: 'Daily, 24/7 Front Desk',
    services: ['Conference Halls', 'Guest Lodging', 'Dining & Catering'],
    shuttleAccess: true,
    landmarkTip: 'East of White House and south-east of Faculty of Technology.',
  },
  {
    id: 'parks-gardens',
    name: 'OAU Biological Gardens (Zoo) & Parks',
    shortName: 'Biological Gardens',
    aliases: ['zoo', 'parks and gardens', 'botanical garden', 'museum', 'nature'],
    category: 'student_life',
    zone: 'South-East Campus',
    x: 615,
    y: 545,
    description:
      'Serene natural reserve, botanical park, and zoological garden popular for relaxation, photography, and natural history visits.',
    hours: 'Daily, 8:00 AM – 6:00 PM',
    services: ['Botanical Park', 'Zoological Section', 'Picnic & Study Lawn'],
    shuttleAccess: true,
    landmarkTip: 'Just north-east of Road 1 Junction toward the Sports Complex and Dam.',
  },
  {
    id: 'oau-dam',
    name: 'OAU Dam & Waterworks',
    shortName: 'OAU Dam',
    aliases: ['dam', 'opa dam', 'waterworks', 'lake'],
    category: 'gate_transport',
    zone: 'South-East Valley',
    x: 590,
    y: 590,
    description:
      'Scenic campus reservoir and water treatment station situated beside Road 1 below the Sports Complex.',
    hours: 'Daylight Hours (Public Perimeter)',
    services: ['Scenic Reservoir', 'Campus Water Supply Plant'],
    shuttleAccess: false,
    landmarkTip: 'East of the Banking Area and south of the Biological Gardens.',
  },
  {
    id: 'maintenance-dept',
    name: 'Works & Maintenance Department',
    shortName: 'Maintenance',
    aliases: ['maintenance', 'works', 'physical planning', 'water and power'],
    category: 'admin',
    zone: 'Northwest Campus',
    x: 135,
    y: 235,
    description:
      'Campus engineering, electrical, water, and facilities maintenance hub near PG Hall and the Ede Road exit.',
    hours: 'Mon–Fri, 8:00 AM – 4:00 PM',
    services: ['Facilities & Utilities', 'Transport Yard', 'Works Permits'],
    shuttleAccess: true,
    landmarkTip: 'Northwest of Fajuyi Hall along the road leading out to Ede Road Gate.',
  },
  {
    id: 'ede-road-gate',
    name: 'Ede Road / Second Gate',
    shortName: 'Ede Gate',
    aliases: ['second gate', 'ede gate', 'ede road', 'ashirifa', 'damico'],
    category: 'gate_transport',
    zone: 'Northwest Boundary',
    x: 90,
    y: 155,
    description:
      'Alternative campus gate connecting Maintenance, PG Hall, and Fajuyi Hall directly toward Ede Road, Damico, and Asherifa off-campus student areas.',
    hours: 'Daily Access (Security Checkpoint)',
    services: ['Off-Campus Student Access', 'Commercial Transport Drop-off', 'Security Post'],
    shuttleAccess: true,
    landmarkTip: 'Follow the northwestern perimeter road past PG Hall and Maintenance.',
  },
  {
    id: 'faculty-agric',
    name: 'Faculty of Agriculture & Teaching Farm',
    shortName: 'Agric Complex',
    aliases: ['agric', 'agriculture', 'teaching farm', 'animal science', 'soil science'],
    category: 'academic',
    zone: 'Northern Academic Wing',
    x: 625,
    y: 88,
    description:
      'Agricultural sciences complex covering Crop Production, Animal Sciences, Agricultural Economics, and the University Teaching & Research Farm.',
    hours: 'Mon–Fri, 7:30 AM – 6:00 PM',
    services: ['Agric Lecture Rooms', 'Research Labs', 'Teaching & Research Farm'],
    shuttleAccess: true,
    landmarkTip: 'North of INTECU and west of the College of Health Sciences.',
  },
  {
    id: 'bookshop-press',
    name: 'University Bookshop & OAU Press',
    shortName: 'OAU Bookshop',
    aliases: ['bookshop', 'unife press', 'books', 'stationery', 'printing press'],
    category: 'student_life',
    zone: 'Academic Core',
    x: 470,
    y: 295,
    description:
      'Official university bookstore and publishing press supplying textbooks, lab manuals, stationery, and OAU academic publications.',
    hours: 'Mon–Fri, 8:00 AM – 4:30 PM',
    services: ['Course Textbooks', 'Stationery', 'OAU Press Publications'],
    shuttleAccess: true,
    landmarkTip: 'Situated along the walkway between Spider Building, Oduduwa Hall, and SUB.',
  },
  {
    id: 'old-buka-arcade',
    name: 'Old Buka & SUB Food Arcade',
    shortName: 'Old Buka / Arcade',
    aliases: ['old buka', 'sub restaurants', 'food arcade', 'butteries', 'eateries'],
    category: 'student_life',
    zone: 'Central Dining',
    x: 475,
    y: 412,
    description:
      'Popular student dining and restaurant strip linking SUB Car Park and New Buka with quick meals, bakeries, smoothies, and student kiosks.',
    hours: 'Daily, 7:00 AM – 10:00 PM',
    services: ['Quick Meals', 'Restaurants & Snacks', 'Printing & POS Kiosks'],
    shuttleAccess: true,
    landmarkTip: 'Right along the footpath connecting SUB Car Park west toward New Buka.',
  },
  {
    id: 'staff-club',
    name: 'Senior Staff Club & Quarters',
    shortName: 'Staff Quarters',
    aliases: ['staff club', 'staff quarters', 'senior staff'],
    category: 'student_life',
    zone: 'East Residential Wing',
    x: 790,
    y: 320,
    description:
      'Residential university staff estate and Senior Staff Club located east of the Health Centre and White House.',
    hours: 'Daily Access (Residential)',
    services: ['Staff Club Lounge', 'Tennis Courts', 'Residential Avenue'],
    shuttleAccess: false,
    landmarkTip: 'East of Health Centre and south of the OAU Conference Centre.',
  },
];

export const CAMPUS_EDGES: CampusEdge[] = [
  { from: 'campus-gate', to: 'banking-area', distanceMeters: 350, corridorName: 'Road 1 Avenue', shuttleRoute: true },
  { from: 'campus-gate', to: 'road1-junction', distanceMeters: 750, corridorName: 'Road 1 Avenue', shuttleRoute: true },
  { from: 'banking-area', to: 'road1-junction', distanceMeters: 420, corridorName: 'Road 1 Avenue', shuttleRoute: true },
  { from: 'road1-junction', to: 'sports-complex', distanceMeters: 620, corridorName: 'Sports Complex Drive', shuttleRoute: true },
  { from: 'road1-junction', to: 'central-market', distanceMeters: 480, corridorName: 'Market Link Road', shuttleRoute: true },
  { from: 'road1-junction', to: 'sub', distanceMeters: 520, corridorName: 'Road 1 — SUB Extension', shuttleRoute: true },
  { from: 'road1-junction', to: 'etf-hall', distanceMeters: 680, corridorName: 'Western Hostel Link', shuttleRoute: true },
  { from: 'sports-complex', to: 'central-market', distanceMeters: 430, corridorName: 'Market East Path' },
  { from: 'central-market', to: 'sub', distanceMeters: 290, corridorName: 'Market — SUB Walkway', shuttleRoute: true },
  { from: 'central-market', to: 'health-centre', distanceMeters: 380, corridorName: 'Health Centre Road', shuttleRoute: true },
  { from: 'sub', to: 'health-centre', distanceMeters: 540, corridorName: 'Health Centre Road', shuttleRoute: true },
  { from: 'sub', to: 'new-buka', distanceMeters: 280, corridorName: 'SUB — New Buka Walkway' },
  { from: 'sub', to: 'dsa', distanceMeters: 210, corridorName: 'SUB — Spider Incline', shuttleRoute: true },
  { from: 'dsa', to: 'spider-building', distanceMeters: 250, corridorName: 'Senate Approach Walkway', coveredWalkway: true, shuttleRoute: true },
  { from: 'new-buka', to: 'etf-hall', distanceMeters: 320, corridorName: 'ETF Footpath' },
  { from: 'new-buka', to: 'awo-hall', distanceMeters: 460, corridorName: 'Awo Hall Avenue', shuttleRoute: true },
  { from: 'new-buka', to: 'alumni-akintola', distanceMeters: 220, corridorName: 'Buka — Alumni Path' },
  { from: 'etf-hall', to: 'awo-hall', distanceMeters: 310, corridorName: 'Hostel Perimeter Road', shuttleRoute: true },
  { from: 'awo-hall', to: 'angola-mozambique', distanceMeters: 360, corridorName: 'Western Hostel Loop', shuttleRoute: true },
  { from: 'awo-hall', to: 'moremi-hall', distanceMeters: 310, corridorName: 'Central Hostel Spine', shuttleRoute: true },
  { from: 'moremi-hall', to: 'alumni-akintola', distanceMeters: 210, corridorName: 'Moremi — Alumni Walkway' },
  { from: 'moremi-hall', to: 'fajuyi-hall', distanceMeters: 340, corridorName: 'Fajuyi — Moremi Road', shuttleRoute: true },
  { from: 'alumni-akintola', to: 'oduduwa-hall', distanceMeters: 270, corridorName: 'Amphitheatre Steps' },
  { from: 'fajuyi-hall', to: 'faculty-edm', distanceMeters: 360, corridorName: 'Fajuyi — EDM Walkway' },
  { from: 'fajuyi-hall', to: 'angola-mozambique', distanceMeters: 580, corridorName: 'Outer Hostel Ring', shuttleRoute: true },
  { from: 'faculty-edm', to: 'oduduwa-hall', distanceMeters: 260, corridorName: 'EDM — Oduduwa Courtyard' },
  { from: 'faculty-edm', to: 'faculty-arts', distanceMeters: 240, corridorName: 'Humanities Link Path' },
  { from: 'oduduwa-hall', to: 'spider-building', distanceMeters: 230, corridorName: 'Oduduwa — Spider Covered Walk', coveredWalkway: true },
  { from: 'oduduwa-hall', to: 'odlt-cluster', distanceMeters: 190, corridorName: 'ODLT Quadrangle' },
  { from: 'oduduwa-hall', to: 'faculty-arts', distanceMeters: 280, corridorName: 'Arts Courtyard Walk' },
  { from: 'spider-building', to: 'odlt-cluster', distanceMeters: 170, corridorName: 'Spider Underpass Walkway', coveredWalkway: true },
  { from: 'spider-building', to: 'library', distanceMeters: 210, corridorName: 'Central Library Quadrangle' },
  { from: 'spider-building', to: 'ajose-lt', distanceMeters: 220, corridorName: 'Spider — White House Covered Walk', coveredWalkway: true },
  { from: 'ajose-lt', to: 'white-house', distanceMeters: 210, corridorName: 'Science Walkway', coveredWalkway: true },
  { from: 'ajose-lt', to: 'health-centre', distanceMeters: 420, corridorName: 'Science — Health Link' },
  { from: 'odlt-cluster', to: 'library', distanceMeters: 160, corridorName: 'Library Steps' },
  { from: 'faculty-arts', to: 'faculty-law', distanceMeters: 230, corridorName: 'Law — Humanities Promenade' },
  { from: 'faculty-arts', to: 'library', distanceMeters: 270, corridorName: 'Library West Walk' },
  { from: 'faculty-law', to: 'library', distanceMeters: 220, corridorName: 'Law — H.O.L. Path' },
  { from: 'library', to: 'intecu-ict', distanceMeters: 240, corridorName: 'Library — ICT Corridor' },
  { from: 'white-house', to: 'faculty-tech', distanceMeters: 260, corridorName: 'Science — Technology Road', shuttleRoute: true },
  { from: 'white-house', to: 'intecu-ict', distanceMeters: 290, corridorName: 'Computer Link Walk' },
  { from: 'intecu-ict', to: 'faculty-tech', distanceMeters: 270, corridorName: 'Technology North Walkway', shuttleRoute: true },
  { from: 'faculty-tech', to: 'college-health-sciences', distanceMeters: 340, corridorName: 'Northern Academic Ring', shuttleRoute: true },
  { from: 'faculty-tech', to: 'conference-centre', distanceMeters: 420, corridorName: 'Conference Centre Road', shuttleRoute: true },
  { from: 'white-house', to: 'conference-centre', distanceMeters: 480, corridorName: 'East Academic Link', shuttleRoute: true },
  { from: 'intecu-ict', to: 'faculty-agric', distanceMeters: 390, corridorName: 'Agric Complex Avenue', shuttleRoute: true },
  { from: 'faculty-agric', to: 'college-health-sciences', distanceMeters: 520, corridorName: 'Northern Research Drive', shuttleRoute: true },
  { from: 'fajuyi-hall', to: 'pg-hall', distanceMeters: 380, corridorName: 'PG Hall Drive', shuttleRoute: true },
  { from: 'fajuyi-hall', to: 'maintenance-dept', distanceMeters: 350, corridorName: 'Maintenance Link Road', shuttleRoute: true },
  { from: 'pg-hall', to: 'maintenance-dept', distanceMeters: 220, corridorName: 'Maintenance — PG Walk' },
  { from: 'pg-hall', to: 'ede-road-gate', distanceMeters: 430, corridorName: 'Ede Road Campus Exit', shuttleRoute: true },
  { from: 'maintenance-dept', to: 'ede-road-gate', distanceMeters: 480, corridorName: 'Ede Road Boundary Drive', shuttleRoute: true },
  { from: 'central-market', to: 'religious-centre', distanceMeters: 460, corridorName: 'Religious Ground Road', shuttleRoute: true },
  { from: 'health-centre', to: 'religious-centre', distanceMeters: 420, corridorName: 'East Chapel Link' },
  { from: 'health-centre', to: 'staff-club', distanceMeters: 460, corridorName: 'Staff Quarters Avenue' },
  { from: 'conference-centre', to: 'staff-club', distanceMeters: 540, corridorName: 'Quarters Perimeter Road' },
  { from: 'road1-junction', to: 'parks-gardens', distanceMeters: 440, corridorName: 'Parks & Gardens Lane' },
  { from: 'parks-gardens', to: 'sports-complex', distanceMeters: 360, corridorName: 'Stadium — Zoo Walk' },
  { from: 'banking-area', to: 'oau-dam', distanceMeters: 350, corridorName: 'Opa Dam Road' },
  { from: 'parks-gardens', to: 'oau-dam', distanceMeters: 260, corridorName: 'Dam Reservoir Path' },
  { from: 'sub', to: 'old-buka-arcade', distanceMeters: 160, corridorName: 'SUB Dining Spine' },
  { from: 'old-buka-arcade', to: 'new-buka', distanceMeters: 150, corridorName: 'Buka Arcade Path' },
  { from: 'spider-building', to: 'bookshop-press', distanceMeters: 160, corridorName: 'Bookshop Courtyard' },
  { from: 'oduduwa-hall', to: 'bookshop-press', distanceMeters: 150, corridorName: 'Bookshop — Oduduwa Walk' },
];

export function findLocationByQuery(query: string): CampusLocation | undefined {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return undefined;

  const exactId = CAMPUS_LOCATIONS.find((loc) => loc.id.toLowerCase() === normalized);
  if (exactId) return exactId;

  const exactName = CAMPUS_LOCATIONS.find(
    (loc) =>
      loc.name.toLowerCase() === normalized ||
      loc.shortName.toLowerCase() === normalized ||
      loc.aliases.some((alias) => alias.toLowerCase() === normalized),
  );
  if (exactName) return exactName;

  return CAMPUS_LOCATIONS.find(
    (loc) =>
      loc.name.toLowerCase().includes(normalized) ||
      loc.shortName.toLowerCase().includes(normalized) ||
      loc.aliases.some((alias) => alias.toLowerCase().includes(normalized) || normalized.includes(alias.toLowerCase())),
  );
}

export function computeCampusRoute(fromId: string, toId: string): ComputedRoute | null {
  const fromLoc = CAMPUS_LOCATIONS.find((l) => l.id === fromId);
  const toLoc = CAMPUS_LOCATIONS.find((l) => l.id === toId);
  if (!fromLoc || !toLoc) return null;

  if (fromId === toId) {
    return {
      from: fromLoc,
      to: toLoc,
      totalDistanceMeters: 0,
      estimatedWalkMinutes: 0,
      shuttleSuggested: false,
      shuttleNote: `You are already at ${toLoc.shortName}.`,
      pathIds: [fromId],
      steps: [],
    };
  }

  const adj = new Map<string, Array<{ neighbor: string; edge: CampusEdge }>>();
  for (const loc of CAMPUS_LOCATIONS) adj.set(loc.id, []);
  for (const edge of CAMPUS_EDGES) {
    adj.get(edge.from)?.push({ neighbor: edge.to, edge });
    adj.get(edge.to)?.push({ neighbor: edge.from, edge });
  }

  const dist = new Map<string, number>();
  const prev = new Map<string, { node: string; edge: CampusEdge } | null>();
  const visited = new Set<string>();

  for (const loc of CAMPUS_LOCATIONS) {
    dist.set(loc.id, Infinity);
    prev.set(loc.id, null);
  }
  dist.set(fromId, 0);

  while (visited.size < CAMPUS_LOCATIONS.length) {
    let current: string | null = null;
    let bestDist = Infinity;
    for (const [id, d] of dist.entries()) {
      if (!visited.has(id) && d < bestDist) {
        bestDist = d;
        current = id;
      }
    }
    if (!current || bestDist === Infinity || current === toId) break;
    visited.add(current);

    for (const { neighbor, edge } of adj.get(current) ?? []) {
      if (visited.has(neighbor)) continue;
      const candidate = bestDist + edge.distanceMeters;
      if (candidate < (dist.get(neighbor) ?? Infinity)) {
        dist.set(neighbor, candidate);
        prev.set(neighbor, { node: current, edge });
      }
    }
  }

  const pathIds: string[] = [];
  const edgesUsed: Array<{ from: string; to: string; edge: CampusEdge }> = [];
  let cursor: string | null = toId;

  while (cursor) {
    pathIds.unshift(cursor);
    const parent = prev.get(cursor);
    if (!parent) break;
    edgesUsed.unshift({ from: parent.node, to: cursor, edge: parent.edge });
    cursor = parent.node;
  }

  if (pathIds[0] !== fromId) return null;

  const totalDistanceMeters = dist.get(toId) ?? 0;
  const estimatedWalkMinutes = Math.max(1, Math.round(totalDistanceMeters / 75));
  const shuttleSuggested = totalDistanceMeters >= 950 && fromLoc.shuttleAccess && toLoc.shuttleAccess;

  const steps: RouteStep[] = edgesUsed.map((segment, index) => {
    const startLoc = CAMPUS_LOCATIONS.find((l) => l.id === segment.from)!;
    const endLoc = CAMPUS_LOCATIONS.find((l) => l.id === segment.to)!;
    const walkMins = Math.max(1, Math.round(segment.edge.distanceMeters / 75));
    const prefix =
      index === 0
        ? `Start from ${startLoc.shortName} and follow ${segment.edge.corridorName}`
        : `Continue onto ${segment.edge.corridorName} toward ${endLoc.shortName}`;

    return {
      instruction: `${prefix}${segment.edge.coveredWalkway ? ' (shaded walkway)' : ''}.`,
      corridor: segment.edge.corridorName,
      fromName: startLoc.shortName,
      toName: endLoc.shortName,
      distanceMeters: segment.edge.distanceMeters,
      walkMinutes: walkMins,
      landmarkHint: endLoc.landmarkTip,
    };
  });

  const shuttleNote = shuttleSuggested
    ? `Campus shuttles operate near both ${fromLoc.shortName} and ${toLoc.shortName}. Cash is not accepted—use ₦100 or ₦200 transport tickets purchased at campus ticket stands.`
    : totalDistanceMeters <= 500
      ? 'Short, comfortable walk across central pathways.'
      : 'Walkable campus path; wear comfortable shoes and follow shaded walkways where marked.';

  return {
    from: fromLoc,
    to: toLoc,
    totalDistanceMeters,
    estimatedWalkMinutes,
    shuttleSuggested,
    shuttleNote,
    pathIds,
    steps,
  };
}

// Calibrated WGS84 GPS coordinates for OAU Ile-Ife campus landmarks
export const OAU_CENTER = { lat: 7.5180, lng: 4.5228 };

// Tight OAU Ile-Ife campus boundary so the map stays strictly inside Obafemi Awolowo University
export const OAU_CAMPUS_BOUNDS = {
  north: 7.5355,
  south: 7.4945,
  east: 4.5425,
  west: 4.5025,
};

// Broader Ile-Ife / OAU corridor bounds so student businesses in Asherifa, Damico, Mayfair, Lagere & Ede Rd can be pinned and viewed
export const ILE_IFE_OAU_BOUNDS = {
  north: 7.565,
  south: 7.435,
  east: 4.615,
  west: 4.465,
};

export const LOCATION_GPS_COORDS: Record<string, { lat: number; lng: number }> = {
  'campus-gate': { lat: 7.4986, lng: 4.5223 },
  'banking-area': { lat: 7.5035, lng: 4.5230 },
  'road1-junction': { lat: 7.5082, lng: 4.5236 },
  'sports-complex': { lat: 7.5105, lng: 4.5318 },
  'central-market': { lat: 7.5138, lng: 4.5282 },
  'health-centre': { lat: 7.5162, lng: 4.5322 },
  sub: { lat: 7.5160, lng: 4.5245 },
  'new-buka': { lat: 7.5150, lng: 4.5205 },
  'old-buka-arcade': { lat: 7.5156, lng: 4.5228 },
  dsa: { lat: 7.5180, lng: 4.5256 },
  'spider-building': { lat: 7.5207, lng: 4.5242 },
  'bookshop-press': { lat: 7.5195, lng: 4.5232 },
  'oduduwa-hall': { lat: 7.5198, lng: 4.5214 },
  library: { lat: 7.5228, lng: 4.5243 },
  'odlt-cluster': { lat: 7.5215, lng: 4.5225 },
  'ajose-lt': { lat: 7.5203, lng: 4.5270 },
  'white-house': { lat: 7.5218, lng: 4.5295 },
  'faculty-tech': { lat: 7.5248, lng: 4.5305 },
  'intecu-ict': { lat: 7.5252, lng: 4.5270 },
  'faculty-agric': { lat: 7.5286, lng: 4.5278 },
  'faculty-arts': { lat: 7.5225, lng: 4.5202 },
  'faculty-law': { lat: 7.5246, lng: 4.5220 },
  'faculty-edm': { lat: 7.5208, lng: 4.5182 },
  'college-health-sciences': { lat: 7.5275, lng: 4.5335 },
  'conference-centre': { lat: 7.5232, lng: 4.5345 },
  'staff-club': { lat: 7.5186, lng: 4.5365 },
  'religious-centre': { lat: 7.5132, lng: 4.5336 },
  'parks-gardens': { lat: 7.5088, lng: 4.5282 },
  'oau-dam': { lat: 7.5064, lng: 4.5262 },
  'fajuyi-hall': { lat: 7.5202, lng: 4.5135 },
  'pg-hall': { lat: 7.5236, lng: 4.5112 },
  'maintenance-dept': { lat: 7.5220, lng: 4.5102 },
  'ede-road-gate': { lat: 7.5266, lng: 4.5082 },
  'moremi-hall': { lat: 7.5178, lng: 4.5175 },
  'alumni-akintola': { lat: 7.5168, lng: 4.5192 },
  'awo-hall': { lat: 7.5155, lng: 4.5142 },
  'angola-mozambique': { lat: 7.5142, lng: 4.5105 },
  'etf-hall': { lat: 7.5122, lng: 4.5162 },
};

export function getDistanceMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

export function getCompassBearing(lat1: number, lng1: number, lat2: number, lng2: number): string {
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const rLat1 = (lat1 * Math.PI) / 180;
  const rLat2 = (lat2 * Math.PI) / 180;
  const y = Math.sin(dLng) * Math.cos(rLat2);
  const x = Math.cos(rLat1) * Math.sin(rLat2) - Math.sin(rLat1) * Math.cos(rLat2) * Math.cos(dLng);
  const deg = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
  const dirs = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
  return dirs[Math.round(deg / 45) % 8];
}

export function findNearestCampusLocation(lat: number, lng: number): {
  location: CampusLocation;
  distanceMeters: number;
} {
  let bestLoc = CAMPUS_LOCATIONS[0];
  let bestDist = Infinity;

  for (const loc of CAMPUS_LOCATIONS) {
    const coords = LOCATION_GPS_COORDS[loc.id];
    if (!coords) continue;
    const d = getDistanceMeters(lat, lng, coords.lat, coords.lng);
    if (d < bestDist) {
      bestDist = d;
      bestLoc = loc;
    }
  }

  return { location: bestLoc, distanceMeters: bestDist };
}

export function geoToMapCoords(lat: number, lng: number): { x: number; y: number; insideBounds: boolean } {
  // Linear projection calibrated between Main Gate (7.4986, 4.5223 -> 500, 650) and Library/Tech
  const x = Math.round(500 + (lng - 4.5242) * 26500);
  const y = Math.round(265 - (lat - 7.5207) * 17500);
  const insideBounds = x >= 40 && x <= 960 && y >= 40 && y <= 670;
  return {
    x: Math.max(40, Math.min(960, x)),
    y: Math.max(40, Math.min(670, y)),
    insideBounds,
  };
}

export function computeCampusRouteFromGps(
  userLat: number,
  userLng: number,
  toId: string,
): ComputedRoute | null {
  const nearest = findNearestCampusLocation(userLat, userLng);
  const isOffCampus = nearest.distanceMeters > 1500;
  const anchorId = isOffCampus ? 'campus-gate' : nearest.location.id;
  const anchorLoc = CAMPUS_LOCATIONS.find((l) => l.id === anchorId)!;
  const anchorCoords = LOCATION_GPS_COORDS[anchorId] ?? { lat: 7.4986, lng: 4.5223 };
  const distanceToAnchor = getDistanceMeters(userLat, userLng, anchorCoords.lat, anchorCoords.lng);
  const bearingToAnchor = getCompassBearing(userLat, userLng, anchorCoords.lat, anchorCoords.lng);

  const baseRoute = computeCampusRoute(anchorId, toId);
  if (!baseRoute) return null;

  const extraWalkMins = isOffCampus ? 0 : Math.max(1, Math.round(distanceToAnchor / 75));
  const introStep: RouteStep = isOffCampus
    ? {
        instruction: `You are currently ${(distanceToAnchor / 1000).toFixed(1)} km from OAU Main Gate (${bearingToAnchor}). Take a Town-Gown bus or transit to OAU Main Gate, buy a ₦100 or ₦200 ticket at the gate booth, then continue below.`,
        corridor: 'Off-Campus Approach to Road 1',
        fromName: 'Your GPS Location',
        toName: anchorLoc.shortName,
        distanceMeters: distanceToAnchor,
        walkMinutes: Math.max(5, Math.round(distanceToAnchor / 400)),
        landmarkHint: anchorLoc.landmarkTip,
      }
    : {
        instruction:
          distanceToAnchor <= 60
            ? `You are right at ${anchorLoc.shortName} (${distanceToAnchor} m).`
            : `From your current GPS location, head ${bearingToAnchor} (${distanceToAnchor} m) to ${anchorLoc.shortName}.`,
        corridor: 'Current GPS Position',
        fromName: 'Your GPS Location',
        toName: anchorLoc.shortName,
        distanceMeters: distanceToAnchor,
        walkMinutes: extraWalkMins,
        landmarkHint: anchorLoc.landmarkTip,
      };

  const totalDistanceMeters = isOffCampus
    ? baseRoute.totalDistanceMeters
    : baseRoute.totalDistanceMeters + distanceToAnchor;

  const estimatedWalkMinutes = isOffCampus
    ? baseRoute.estimatedWalkMinutes
    : baseRoute.estimatedWalkMinutes + extraWalkMins;

  return {
    ...baseRoute,
    totalDistanceMeters,
    estimatedWalkMinutes,
    steps: distanceToAnchor <= 40 && !isOffCampus ? baseRoute.steps : [introStep, ...baseRoute.steps],
    shuttleNote: isOffCampus
      ? `Off-campus GPS detected (${(distanceToAnchor / 1000).toFixed(1)} km from Main Gate). Once at OAU Main Gate, campus shuttles use ₦100/₦200 tickets (no cash).`
      : baseRoute.shuttleNote,
    gpsOrigin: {
      lat: userLat,
      lng: userLng,
      nearestLandmarkId: anchorLoc.id,
      nearestLandmarkName: anchorLoc.shortName,
      distanceToNearestMeters: distanceToAnchor,
      isOffCampus,
    },
  };
}

export interface FresherChecklistItem {
  id: string;
  phase: string;
  title: string;
  office: string;
  locationId: string;
  summary: string;
  documentsNeeded: string[];
}

export const FRESHER_CHECKLIST: FresherChecklistItem[] = [
  {
    id: 'jamb-acceptance',
    phase: 'Stage 1 · Admission & Portal',
    title: 'Accept Admission on JAMB CAPS & OAU ePortal',
    office: 'Admissions & ICT Portal',
    locationId: 'intecu-ict',
    summary:
      'Accept your offer on JAMB CAPS, print your JAMB Admission Letter, log in to eportal.oauife.edu.ng to upload bio-data, and generate your acceptance & tuition invoice.',
    documentsNeeded: ['JAMB Result Slip', 'JAMB Admission Letter', 'O’Level Result (WAEC/NECO)', 'Birth Certificate'],
  },
  {
    id: 'medical-clearance',
    phase: 'Stage 2 · Health Screening',
    title: 'Register on UniCare & Complete Physical Screening',
    office: 'UniCare App & University Health Centre',
    locationId: 'health-centre',
    summary:
      'Health Centre registration does NOT start on the ePortal—it starts on the UniCare app. Install the UniCare app first, complete your registration and follow all required steps in the app, then visit the University Health Centre for your physical screening and test.',
    documentsNeeded: ['UniCare App Registration', 'Passport Photographs', 'Payment Receipt (if requested in app)'],
  },
  {
    id: 'faculty-departmental',
    phase: 'Stage 3 · Academic Clearance',
    title: 'Faculty & Departmental File Verification',
    office: 'Faculty Deanery & Department',
    locationId: 'spider-building',
    summary:
      'Present original credentials at your Faculty Secretary’s office and Departmental Screening desk to open your student file and get your official Matriculation Number verified.',
    documentsNeeded: ['Original & Photocopies of O’Level', 'Certificate of Origin', 'Attestation Letters', 'Admission Letter'],
  },
  {
    id: 'course-registration',
    phase: 'Stage 4 · Courses & Timetable',
    title: 'Harmattan Semester Course Registration',
    office: 'ePortal & Departmental Part Adviser',
    locationId: 'intecu-ict',
    summary:
      'Consult your Part Adviser for compulsory and elective courses (typically 18–24 units), register them on the OAU ePortal before the deadline, and print 4 signed copies.',
    documentsNeeded: ['Departmental Course Handbook', 'Tuition Payment Receipt', 'Part Adviser Signature'],
  },
  {
    id: 'hostel-balloting',
    phase: 'Stage 5 · Accommodation',
    title: 'Apply for Bed Space Allocation (ePortal)',
    office: 'Division of Student Affairs (DSA)',
    locationId: 'dsa',
    summary:
      'Participate in online bed space balloting on the ePortal after paying tuition. Once allotted a hall (e.g., Angola, Mozambique, Awo, Moremi), clear with your Hall Warden and Porter.',
    documentsNeeded: ['Bed Space Allocation Slip', 'Hostel Fee Receipt', 'Passport Photos'],
  },
  {
    id: 'library-id-capture',
    phase: 'Stage 6 · Campus Identity',
    title: 'ID Card Capture & H.O.L. Library Registration',
    office: 'INTECU & Hezekiah Oluwasanmi Library',
    locationId: 'library',
    summary:
      'Complete biometric capture for your OAU Student ID card at INTECU / Computer Building, then register at H.O.L. Library to activate borrowing and reading room access.',
    documentsNeeded: ['Signed Course Form', 'Tuition Receipt', 'Passport Photo'],
  },
];

export interface FresherGuideSection {
  id: string;
  title: string;
  subtitle: string;
  audience: 'New Freshers' | 'Prospective Students' | 'Campus Life';
  summary: string;
  keyPoints: string[];
  relatedLocationId?: string;
}

export const FRESHER_GUIDES: FresherGuideSection[] = [
  {
    id: 'admissions-guide',
    title: 'Prospective Student Admissions & Cut-off Guide',
    subtitle: 'UTME, OAU Post-UTME / Screening & Direct Entry Essentials',
    audience: 'Prospective Students',
    summary:
      'Admission into Great Ife combines your JAMB UTME score, O’Level grades, and OAU Post-UTME screening aggregate. Ensure your O’Level subjects strictly match your chosen faculty.',
    keyPoints: [
      'Minimum UTME benchmark is generally 200+ (competitive faculties like Medicine, Law, Pharmacy, and Computer Science require significantly higher aggregates).',
      'Upload your O’Level results (maximum two sittings, or one sitting where required) directly onto JAMB CAPS before screening closes.',
      'Use OAU’s official admission portal (admissions.oauife.edu.ng) for verified screening dates and cut-off announcements.',
    ],
    relatedLocationId: 'spider-building',
  },
  {
    id: 'campus-transport',
    title: 'Getting Around Campus & Town-Gown Transit',
    subtitle: 'Campus Shuttles, Town-Gown Buses & Pedestrian Corridors',
    audience: 'Campus Life',
    summary:
      'OAU’s sprawling campus connects town (Mayfair, Lagere, Sabo) through Road 1 into the central SUB hub, from where internal shuttles and shaded walkways branch to all faculties.',
    keyPoints: [
      'Cash is not accepted on OAU campus transport—commuters board using prepaid ₦100 and ₦200 transport tickets bought at designated ticket stands (Main Gate, SUB, and major stops).',
      'Town-Gown Buses run between Campus Gate / SUB and Mayfair, Lagere, Sabo, and OAU Teaching Hospital (OAUTHC).',
      'Internal Campus Shuttles circulate between Main Gate, SUB, Fajuyi/Awo hostels, Spider Building, White House, and Faculty of Technology.',
      'Covered concrete walkways link Spider Building, Oduduwa Hall, ODLT, and White House—ideal during midday sun or rainy Harmattan/Rain seasons.',
    ],
    relatedLocationId: 'sub',
  },
  {
    id: 'hostel-culture',
    title: 'Halls of Residence & Living Tips',
    subtitle: 'Understanding Awo, Fajuyi, Angola, Mozambique, Moremi & ETF',
    audience: 'New Freshers',
    summary:
      'Living on campus puts you 5–10 minutes from lecture halls and libraries. Freshers are frequently accommodated in Angola (male) and Mozambique (female) alongside other halls.',
    keyPoints: [
      'Never buy or transfer bed spaces unofficially—always verify allocations through the ePortal and your Hall Porter Lodge.',
      'New Buka, Central Market, and hall buttery stalls provide affordable meals; keep reusable flasks and power banks ready.',
      'Respect hall visiting hours (typically ending at 8:00 PM) and keep your student ID on you when moving late after TDB study sessions.',
    ],
    relatedLocationId: 'moremi-hall',
  },
  {
    id: 'oau-slang',
    title: 'Essential OAU Campus Vocabulary',
    subtitle: 'Speak Great Ife like a returning student from Day 1',
    audience: 'Campus Life',
    summary:
      'Knowing OAU landmarks by their everyday student names saves time when asking for directions.',
    keyPoints: [
      'Spider Building: The Senate & Secretariat building resting on V-shaped pillars.',
      'H.O.L.: Hezekiah Oluwasanmi Library (the main library).',
      'White House: Faculty of Science complex.',
      'TDB ("Till Day Break"): Overnight reading sessions at lecture theatres or the library during tests and exams.',
      'Oke-Opa & Road 1: Main access hill/corridor leading out toward Ile-Ife town.',
    ],
    relatedLocationId: 'oduduwa-hall',
  },
  {
    id: 'safety-health',
    title: 'Health, Safety & Emergency Contacts',
    subtitle: '24/7 Campus Medical Care & Security Support',
    audience: 'New Freshers',
    summary:
      'The University Health Centre operates round-the-clock for emergencies, while the Campus Security Unit patrols hostels and academic corridors.',
    keyPoints: [
      'Install and register on the UniCare app first to start your Health Centre registration before going for physical screening—do not wait until an exam emergency.',
      'Use well-lit main corridors (SUB–Spider, Fajuyi–Oduduwa) when returning from late evening reading.',
      'Keep your Faculty Secretary, Part Adviser, and Hall Warden contacts saved in your phone.',
    ],
    relatedLocationId: 'health-centre',
  },
];

export interface DirectoryEntry {
  id: string;
  name: string;
  category:
    | 'Restaurants & Food'
    | 'Snacks, Shawarma & Suya'
    | 'Hangout & Events'
    | 'Fashion & Campus Shops'
    | 'Hostel'
    | 'Dining & Services'
    | 'Student Support'
    | 'Faculty'
    | 'Administration'
    | 'Health & Safety';
  locationId: string;
  zone: string;
  hours: string;
  contactInfo: string;
  summary: string;
}

export const DIRECTORY_ENTRIES: DirectoryEntry[] = [
  // Official Campus Dining Hubs (University landmarks only — private businesses list as paid Campus Partners)
  {
    id: 'dir-new-buka',
    name: 'New Buka Student Dining Hub',
    category: 'Dining & Services',
    locationId: 'new-buka',
    zone: 'Central-West Dining',
    hours: 'Daily, 7:00 AM – 9:30 PM',
    contactInfo: 'Official Campus Dining Area (West of SUB)',
    summary: 'OAU’s central student dining area. Individual restaurants, caterers, and food brands can claim a paid Campus Partner spot above to show their menu, WhatsApp & Call buttons.',
  },
  {
    id: 'dir-old-buka',
    name: 'Old Buka & SUB Food Corridor',
    category: 'Dining & Services',
    locationId: 'old-buka-arcade',
    zone: 'Between SUB Car Park & New Buka',
    hours: 'Daily, 7:00 AM – 10:00 PM',
    contactInfo: 'SUB — New Buka walkway',
    summary: 'Historic campus dining corridor between SUB and New Buka. Private vendors can apply for a sponsored listing to appear in the Directory and ChatOAU answers.',
  },
  // Official University Event & Relaxation Landmarks
  {
    id: 'dir-oduduwa-events',
    name: 'Oduduwa Hall & Open-Air Amphitheatre',
    category: 'Hangout & Events',
    locationId: 'oduduwa-hall',
    zone: 'Academic Core West',
    hours: 'Events & Shows, 7:00 AM – 9:00 PM',
    contactInfo: 'Main Auditorium & Amphitheatre',
    summary: 'OAU’s iconic venue for concerts, stage plays, cultural festivals, convocation, matriculation, departmental dinners, and public lectures.',
  },
  {
    id: 'dir-conference-events',
    name: 'OAU Conference Centre & Guest Houses',
    category: 'Hangout & Events',
    locationId: 'conference-centre',
    zone: 'Northeast Campus',
    hours: 'Daily, 24/7 Front Desk',
    contactInfo: 'Event Halls & Guest Lodging',
    summary: 'University hospitality and event venue hosting academic conferences, seminars, banquets, and overnight guest lodging.',
  },
  {
    id: 'dir-bio-gardens',
    name: 'OAU Biological Gardens (Zoo) & Picnic Lawn',
    category: 'Hangout & Events',
    locationId: 'parks-gardens',
    zone: 'South-East Campus (Road 1)',
    hours: 'Daily, 8:00 AM – 6:00 PM',
    contactInfo: 'Parks & Gardens Drive',
    summary: 'Peaceful green park and zoological garden ideal for relaxing, photography, picnics, and weekend strolls with friends.',
  },
  {
    id: 'dir-sports-hangout',
    name: 'OAU Sports Complex & Stadium',
    category: 'Hangout & Events',
    locationId: 'sports-complex',
    zone: 'Southeast Campus',
    hours: 'Daily, 6:00 AM – 8:00 PM',
    contactInfo: 'Main Bowl & Courts',
    summary: 'Stadium, basketball and tennis courts, running tracks, and outdoor spaces for campus games and fitness.',
  },
  // Official Campus Market Hub
  {
    id: 'dir-central-market-shops',
    name: 'OAU Central Market',
    category: 'Dining & Services',
    locationId: 'central-market',
    zone: 'Central-East (South of Health Centre)',
    hours: 'Mon–Sat, 7:30 AM – 7:30 PM',
    contactInfo: 'University Market Grounds',
    summary: 'Main campus marketplace location for groceries, stationery, and essentials. Individual shops, fashion brands, and salons list as paid Campus Partners.',
  },
  // Campus Services & Banking
  {
    id: 'dir-sub',
    name: 'Student Union Building (SUB) & Shuttle Park',
    category: 'Dining & Services',
    locationId: 'sub',
    zone: 'Central Hub',
    hours: 'Daily, 6:30 AM – 10:00 PM',
    contactInfo: 'Central Transit & Printing Arcade',
    summary: 'Primary campus shuttle terminal (₦100/₦200 tickets), printing & binding shops, cybercafés, and student union offices.',
  },
  {
    id: 'dir-banking',
    name: 'Campus Banking Area & ATMs',
    category: 'Dining & Services',
    locationId: 'banking-area',
    zone: 'Road 1 South',
    hours: 'Mon–Fri, 8:00 AM – 4:00 PM (ATMs 24/7)',
    contactInfo: 'Access, UBA, GTBank, Zenith Branches',
    summary: 'Full banking services, cash withdrawals, and school fee support near the Main Gate.',
  },
  // Official University Offices, Faculties & Hostels
  {
    id: 'dir-exams-records',
    name: 'Exams & Records / Academic Affairs',
    category: 'Administration',
    locationId: 'spider-building',
    zone: 'Spider Building (Senate)',
    hours: 'Mon–Fri, 8:00 AM – 4:00 PM',
    contactInfo: 'Registrar Wing · Ground & 1st Floor',
    summary: 'Official transcripts, statement of results, academic records verification, and matriculation inquiries.',
  },
  {
    id: 'dir-bursary',
    name: 'University Bursary & Student Accounts',
    category: 'Administration',
    locationId: 'spider-building',
    zone: 'Spider Building (Secretariat)',
    hours: 'Mon–Fri, 8:00 AM – 4:00 PM',
    contactInfo: 'Secretariat Wing · Remita Verification',
    summary: 'Tuition reconciliation, acceptance fee verification, and official payment receipts.',
  },
  {
    id: 'dir-dsa',
    name: 'Division of Student Affairs (DSA)',
    category: 'Student Support',
    locationId: 'dsa',
    zone: 'Central Admin (Above SUB)',
    hours: 'Mon–Fri, 8:00 AM – 4:00 PM',
    contactInfo: 'Student Welfare & Accommodation Desk',
    summary: 'Hostel balloting support, NYSC mobilization, scholarship advisories, and student organization permits.',
  },
  {
    id: 'dir-intecu',
    name: 'INTECU & ePortal Helpdesk',
    category: 'Student Support',
    locationId: 'intecu-ict',
    zone: 'Computer Buildings Wing',
    hours: 'Mon–Fri, 8:00 AM – 4:00 PM',
    contactInfo: 'eportal.oauife.edu.ng · ICT Support Desk',
    summary: 'ePortal login resets, course form technical fixes, campus Wi-Fi onboarding, and ID card capture.',
  },
  {
    id: 'dir-hol',
    name: 'Hezekiah Oluwasanmi Library (H.O.L.)',
    category: 'Student Support',
    locationId: 'library',
    zone: 'Academic Core North',
    hours: 'Mon–Fri 8:00 AM – 10:00 PM · Sat 8:00 AM – 4:00 PM',
    contactInfo: 'Circulation Desk · Main Quadrangle',
    summary: 'Central university library card registration, quiet study floors, digital journals, and thesis archives.',
  },
  {
    id: 'dir-health',
    name: 'University Health Centre',
    category: 'Health & Safety',
    locationId: 'health-centre',
    zone: 'Central-East Road',
    hours: '24/7 Emergency · Outpatient 8:00 AM – 4:00 PM',
    contactInfo: 'UniCare App · Medical Screening & Emergency Bay',
    summary: 'Student outpatient clinic, 24-hour ambulance/emergency bay, pharmacy, and fresher medical screening (registration starts on the UniCare app, followed by physical screening).',
  },
  {
    id: 'dir-tech',
    name: 'Faculty of Technology',
    category: 'Faculty',
    locationId: 'faculty-tech',
    zone: 'Northeast Academic Wing',
    hours: 'Mon–Fri, 7:30 AM – 7:00 PM',
    contactInfo: 'Deanery · Tech Building',
    summary: 'Computer Science & Engineering, Civil, Mechanical, Electronic & Electrical, Chemical, Material & Agricultural Engineering.',
  },
  {
    id: 'dir-science',
    name: 'Faculty of Science (White House)',
    category: 'Faculty',
    locationId: 'white-house',
    zone: 'Science & Tech Wing',
    hours: 'Mon–Fri, 7:30 AM – 6:30 PM',
    contactInfo: 'Deanery · White House',
    summary: 'Physics, Chemistry, Mathematics, Biochemistry, Microbiology, Botany, Zoology, and Geology.',
  },
  {
    id: 'dir-arts-socsci',
    name: 'Faculties of Arts & Social Sciences',
    category: 'Faculty',
    locationId: 'faculty-arts',
    zone: 'Northwest Academic Wing',
    hours: 'Mon–Fri, 7:30 AM – 6:30 PM',
    contactInfo: 'Humanities & Social Sciences Blocks',
    summary: 'English, History, Economics, Political Science, Sociology, Psychology, Geography, and Philosophy.',
  },
  {
    id: 'dir-law',
    name: 'Faculty of Law',
    category: 'Faculty',
    locationId: 'faculty-law',
    zone: 'Northwest Academic Wing',
    hours: 'Mon–Fri, 8:00 AM – 6:00 PM',
    contactInfo: 'Law Secretariat & Moot Court',
    summary: 'Jurisprudence, Public Law, Business Law, International Law, and Law Library.',
  },
  {
    id: 'dir-edm',
    name: 'Faculty of Environmental Design & Management',
    category: 'Faculty',
    locationId: 'faculty-edm',
    zone: 'West Academic Wing',
    hours: 'Mon–Fri, 7:30 AM – 8:00 PM',
    contactInfo: 'EDM Courtyard Studios',
    summary: 'Architecture, Estate Management, Urban & Regional Planning, Building, Quantity Surveying, Fine Arts.',
  },
  {
    id: 'dir-chs',
    name: 'College of Health Sciences & Pharmacy',
    category: 'Faculty',
    locationId: 'college-health-sciences',
    zone: 'Far Northeast Campus',
    hours: 'Mon–Fri, 8:00 AM – 6:00 PM',
    contactInfo: 'Basic Medical Sciences & Pharmacy',
    summary: 'Medicine & Surgery, Dentistry, Nursing Science, Medical Rehabilitation, and Pharmacy.',
  },
  {
    id: 'dir-awo-faj',
    name: 'Awolowo & Fajuyi Halls (Male)',
    category: 'Hostel',
    locationId: 'awo-hall',
    zone: 'Hostel Zone West / North',
    hours: '24/7 Resident Access',
    contactInfo: 'Hall Porter Lodges',
    summary: 'Historic male undergraduate residences with reading rooms and direct paths to Academic Core.',
  },
  {
    id: 'dir-moremi-moz',
    name: 'Moremi, Alumni & Mozambique Halls (Female)',
    category: 'Hostel',
    locationId: 'moremi-hall',
    zone: 'Hostel Zone Central / West',
    hours: '24/7 Resident Access',
    contactInfo: 'Hall Porter Lodges',
    summary: 'Undergraduate female halls centrally located near New Buka, SUB, and Oduduwa Hall.',
  },
];

export interface AcademicFacultyInfo {
  name: string;
  nickname: string;
  locationId: string;
  departments: string[];
  degreeDuration: string;
}

export const ACADEMIC_FACULTIES: AcademicFacultyInfo[] = [
  {
    name: 'Faculty of Administration',
    nickname: 'Admin Block',
    locationId: 'faculty-arts',
    departments: ['Accounting', 'Management & Accounting', 'Public Administration', 'Local Government Studies', 'International Relations'],
    degreeDuration: '4 Years',
  },
  {
    name: 'Faculty of Agriculture',
    nickname: 'Agric Complex',
    locationId: 'white-house',
    departments: ['Agricultural Economics', 'Animal Sciences', 'Crop Production', 'Soil Science', 'Family, Nutrition & Consumer Sciences'],
    degreeDuration: '5 Years',
  },
  {
    name: 'Faculty of Arts',
    nickname: 'Humanities',
    locationId: 'faculty-arts',
    departments: ['English', 'History', 'Linguistics & African Languages', 'Philosophy', 'Dramatic Arts', 'Music', 'Religious Studies'],
    degreeDuration: '4 Years',
  },
  {
    name: 'College of Health Sciences',
    nickname: 'Basic Medical / Clinical',
    locationId: 'college-health-sciences',
    departments: ['Medicine & Surgery (MBChB)', 'Dentistry', 'Nursing Science', 'Medical Rehabilitation', 'Anatomy & Physiology'],
    degreeDuration: '5–6 Years',
  },
  {
    name: 'Faculty of Education',
    nickname: 'Education Wing',
    locationId: 'faculty-arts',
    departments: ['Educational Foundations', 'Science & Tech Education', 'Arts & Social Science Education', 'Physical & Health Education'],
    degreeDuration: '4 Years',
  },
  {
    name: 'Faculty of Environmental Design & Management',
    nickname: 'EDM',
    locationId: 'faculty-edm',
    departments: ['Architecture', 'Building', 'Estate Management', 'Quantity Surveying', 'Urban & Regional Planning', 'Fine & Applied Arts'],
    degreeDuration: '5 Years',
  },
  {
    name: 'Faculty of Law',
    nickname: 'Law',
    locationId: 'faculty-law',
    departments: ['Business Law', 'International Law', 'Jurisprudence & Private Law', 'Public Law'],
    degreeDuration: '5 Years',
  },
  {
    name: 'Faculty of Pharmacy',
    nickname: 'Pharmacy',
    locationId: 'college-health-sciences',
    departments: ['Pharmaceutics', 'Pharmaceutical Chemistry', 'Pharmacology', 'Pharmacognosy', 'Clinical Pharmacy'],
    degreeDuration: '5–6 Years (PharmD)',
  },
  {
    name: 'Faculty of Science',
    nickname: 'White House',
    locationId: 'white-house',
    departments: ['Biochemistry', 'Chemistry', 'Geology', 'Mathematics', 'Microbiology', 'Physics', 'Statistics', 'Zoology'],
    degreeDuration: '4 Years',
  },
  {
    name: 'Faculty of Social Sciences',
    nickname: 'Social Sciences',
    locationId: 'faculty-arts',
    departments: ['Economics', 'Geography', 'Political Science', 'Psychology', 'Sociology & Anthropology', 'Demography'],
    degreeDuration: '4 Years',
  },
  {
    name: 'Faculty of Technology',
    nickname: 'Tech',
    locationId: 'faculty-tech',
    departments: ['Computer Science & Engineering', 'Civil Engineering', 'Mechanical Engineering', 'Electronic & Electrical Eng', 'Chemical Engineering', 'Food Science & Tech'],
    degreeDuration: '5 Years',
  },
];

export const OAU_GRADE_SCALE = [
  { grade: 'A', range: '70 – 100', points: 5, remark: 'Excellent' },
  { grade: 'B', range: '60 – 69', points: 4, remark: 'Very Good' },
  { grade: 'C', range: '50 – 59', points: 3, remark: 'Good' },
  { grade: 'D', range: '45 – 49', points: 2, remark: 'Fair' },
  { grade: 'E', range: '40 – 44', points: 1, remark: 'Pass' },
  { grade: 'F', range: '0 – 39', points: 0, remark: 'Fail' },
] as const;

export function classifyOauCgpa(cgpa: number): { label: string; summary: string } {
  if (cgpa >= 4.5) return { label: 'First Class Honours', summary: '4.50 – 5.00 · Top Academic Distinction' };
  if (cgpa >= 3.5) return { label: 'Second Class Upper (2:1)', summary: '3.50 – 4.49 · Strong Honours Standing' };
  if (cgpa >= 2.4) return { label: 'Second Class Lower (2:2)', summary: '2.40 – 3.49 · Standard Honours Standing' };
  if (cgpa >= 1.5) return { label: 'Third Class Honours', summary: '1.50 – 2.39 · Keep pushing upward' };
  if (cgpa >= 1.0) return { label: 'Pass Standing', summary: '1.00 – 1.49 · Consult Part Adviser promptly' };
  return { label: 'Probation / Below Minimum', summary: 'Below 1.00 · Immediate academic advising required' };
}

export const ACADEMIC_PROCEDURES = [
  {
    title: 'Harmattan & Rain Semesters',
    detail:
      'OAU runs two main semesters each academic session: Harmattan Semester (first semester) and Rain Semester (second semester), each typically spanning 13–15 weeks of lectures plus examinations.',
  },
  {
    title: 'Course Registration & Add/Drop Window',
    detail:
      'All students register courses online via eportal.oauife.edu.ng within the registration window (normally 15–24 units per semester). Late registration attracts a penalty fee, and course adjustments happen only during the Add/Drop window.',
  },
  {
    title: 'Part Adviser Approval & Attendance',
    detail:
      'Print four copies of your registered course form for your Part Adviser, HOD, and Faculty file. Departments enforce a 75% lecture attendance threshold for exam eligibility.',
  },
  {
    title: 'Academic Standing & Warning/Probation',
    detail:
      'Maintaining a Cumulative GPA of at least 1.00 is mandatory to stay in good standing. Students below 1.00 receive academic probation advising from their Faculty and Part Adviser.',
  },
];
