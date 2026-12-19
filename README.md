

A³ Learner Binder

Learner progress, wellbeing and safeguarding for Our Lady of Peace Montessori Center (OLPMC)


Built by MindLink Connect





Table of Contents


Overview

Purpose and Rationale

Program Foundation

System Design

Repository Structure

Technology Stack

Getting Started

Project Status

Safety and Ethics

Credits and License



Overview

The A³ Learner Binder is a web and mobile application for learners in Grades 1 to 3. It records progress across three dimensions, Aptitude, Attitude and Academic (A³), and keeps wellbeing and child-protection information in a restricted, audited space. Teachers, guidance staff, families and learners each get a view that matches their role.


Component	Location	Description
Shared platform	admin/	Authentication, organizations, roles and permissions, audit logging, AI providers and shared server code
Binder backend	binder/backend/	GraphQL and REST API, Prisma data models, business rules and tests
Binder web app	binder/frontend/	Staff and family web interface
Binder mobile app	binder/mobile/	Teacher, family and learner app for phones and tablets


Purpose and Rationale

Purpose

The Binder turns the OLPMC curriculum and learner-profile model into working software. Teachers log observations and rubric scores during normal classroom work. The system calculates each learner's A³ bands every quarter. The guidance counselor and the designated safeguarding lead get a protected place for wellbeing and child-protection records. Parents and learners see only what policy allows.


Why we build it


Make the educational approach visible. The OLPMC Core Curriculum combines Montessori, Reggio Emilia and Waldorf. A learner's strengths, approach to learning and mastery are hard to see under that blend. A³ gives every teacher one shared way to describe them.

Separate evidence from safeguarding judgment. A learner with strong scores can still be masking distress. The Binder keeps A³ evidence and safeguarding profiles as distinct layers, so neither silently decides the other.

Control access to child-protection records. Concerns follow an authorized route: homeroom teacher, then guidance counselor, then parents. Administrators see counts only. The code enforces this with audit logging, encryption and retention rules.

Reduce teacher paperwork. Observations are logged from dropdowns, by voice, or from a tablet, including offline.

Partner with families. Parents get a portal for the calendar, consent forms, class moments, conference booking and data-rights requests.



Program Foundation

The software implements three bodies of design work: the Core Curriculum, the A³ Learner Profiles, and the Social Needs and Rubric integration spec.


Core Curriculum, Grades 1 to 3

Area	Coverage
Pedagogical approach	Montessori sets how the child works, Reggio Emilia sets what the group investigates, Waldorf sets rhythm and timing. The lead approach shifts by grade.
Developmental stages	Pre-Grade 1 (ages 4 to 5) through Grade 3 (ages 8 to 9), informed by Piaget, Erikson and Vygotsky.
Scaffolded standards	Literacy (English), Filipino, Numeracy, Science, and Speaking, Listening and Arts, progressing from Casa through Grade 3.
Pacing	Quarterly themes (Belonging, Community, Inquiry, Showcase) and an illustrative daily rhythm.
Learner profile	A³ with four criteria per dimension, each scored 1 to 4.
Safeguarding profiles	Secure and Supported, Vulnerable or At-Risk, Resilient but Overlooked.
MLCAT	The MindLink Child Assessment Tool, a wellbeing screen for ages 6 to 17, given in Terms 1 and 3 or on referral, with parental consent.
Inclusion	The ILC (SPED) program follows the same standards, paced by each learner's individual plan.

A³ criteria

Dimension	Criterion 1	Criterion 2	Criterion 3	Criterion 4
Aptitude	Quick uptake of new ideas	Depth of interest	Originality	Transfer to new tasks
Attitude	Curiosity	Focus and persistence	Self-regulation	Collaboration
Academic	Accuracy	Reasoning	Communication	Effort and independence

Learner profiles

Eight learner personalities, each linked to a safeguarding profile, with a typical A³ signature, a safeguarding lens, environmental factors to check, and a suggested program response:


The Secure Explorer, The Protected Learner, The Quiet Achiever, The Feelings Navigator, The Focused Organiser, The Friendly Connector, The Open-Door Learner, The Calm Decision-Maker.


Governing rules:



Personalities are planning tools, not diagnoses, and are never shown to learners.

Scores alone never assign a personality or a safeguarding profile. Trained staff assign them with the guidance counselor after a full school year of evidence and review them each quarter.

Any disclosure or immediate risk goes straight to the designated safeguarding lead.

Environmental deficits are hypotheses about what the environment lacks, not conclusions about the child or family.


Social Needs lens and unified rubric (draft spec v0.1)


Four independent layers: Evidence (A³), Safeguarding profile, Personality, and an optional Social-needs lens. No layer can change another.

The lens is a working hypothesis. It uses only classroom-observable behavior, is never assigned by AI, is never shown to learners, and never changes a score, band, profile or alert. A one-section Grade 2 pilot with stop rules is proposed.

One rubric: four criteria per dimension, each scored 1 to 4, totaled out of 16. Bands are Proficient at 80% or more, Approaching at 60% to 79.99%, and Beginner below 60%. Academic is weighted 40% formative and 60% summative.

Known naming conflict: a learner scoring 3 on all four criteria earns 75%, which is Approaching. The spec recommends renaming the criterion levels to Emerging, Developing, Secure and Advanced so they do not clash with band names.

Developer guidance: proposed entities, business rules R-01 to R-13, a role visibility matrix, rubric engine test cases T-01 to T-10 and a gap register.



The social-needs lens is not yet implemented. The safeguarding schema has a personality field, but the lens tables and rules in the spec are not built.




System Design

Rubric and scoring

Implemented in binder/backend/src/modules/binder/progress.ts. Rule sets are versioned (BinderRuleSet). Defaults:


Setting	Default
Criterion scale	1 to 4
Proficient cutoff	80%
Approaching cutoff	60%
Academic weights	40% formative, 60% summative

Results are stored per learner and quarter in BinderDimensionScore. Rule-set edits are validated, for example the Approaching cutoff must stay below the Proficient cutoff.


Roles and visibility

Role	Access
Homeroom teacher	Own class, A³ bands, classroom strategies. No safeguarding profiles.
Guidance counselor	Full wellbeing view, MLCAT results, profiles, referrals.
Safeguarding lead	Concerns, flags (a safety flag not acknowledged within the hour escalates), restricted records.
Principal, admin, HR	Counts only. Exports suppress small groups.
Parent or guardian	Family portal for their own child: calendar, forms, moments, privacy and data requests.
Learner	Kid mode only: check-ins, goals and peer feedback. No bands and no profiles.

Security and privacy controls


Restricted records and files are encrypted at rest (FILES_KEY).

Uploaded files are scanned with ClamAV.

Reads of restricted data are audited. Emergency "break glass" access is recorded.

Retention periods per record kind are set by the data protection officer. A background job removes expired data and writes an audit row that omits the child's name.

Step-up authentication for sensitive actions, two-step sign-in, CSRF and CORS protection, and rate limits on public routes.

MLCAT results arrive only over HMAC-signed service-to-service requests and never change scores or assign a profile.

Mobile devices can be remotely wiped. The app does not store scores, attention reasons or restricted records on the device.


Binder backend modules

Located in binder/backend/src/modules/binder/.


Area	Modules
Learning and progress	progress, reports, curriculum, plan, plan-rules, classnote, casa
Evidence and capture	evidence, voice
Safeguarding and wellbeing	safeguarding, mlcat, profiles, guidance
Family	family, forms, conferences
Staff and school	staff, enrollment, ce, school
Devices and privacy	devices, retention, exports, prefs, help

Prisma schemas are in binder/backend/prisma/schema/.


Web app routes


/binder: learners, classes, observations, quarters, pacing, curriculum, portfolio, reports, MLCAT, records, staff, CE, conferences, privacy, settings, help

/family: calendar, forms, privacy

/kid: Kid mode


Mobile app

Expo and React Native with Expo Router. It covers teacher flows (class logging, notes, capture, voice drafts, learner view), family screens, Kid mode, an offline queue, push notifications and over-the-air updates. See binder/mobile/README.md and binder/mobile/BUILDING.md.



Repository Structure

A3-A5-Learner-binder/
├── admin/                 Shared platform
│   ├── backend/           Express 5, Apollo GraphQL, Prisma 7
│   │   ├── prisma/        Schemas, migrations, seeds
│   │   ├── src/platform/  Shared server code used by every app
│   │   └── tests/         Vitest suites
│   ├── frontend/          Astro, React, Tailwind
│   │   └── src/ui/        Shared UI package
│   └── services/          Docker services: ClamAV, Elasticsearch, Mailpit, Whisper, Graphiti
├── binder/                Learner Binder
│   ├── backend/           API modules, Prisma schemas, tests
│   ├── frontend/          Web app
│   ├── mobile/            Expo app
│   ├── docker-compose.yml
│   └── Dockerfile
└── LICENSE


Technology Stack

Layer	Technology
Backend	Node.js 22, TypeScript, Express 5, Apollo Server (GraphQL), Prisma 7
Database	MySQL 8 or MariaDB
Web	Astro, React 18, Tailwind CSS 4, MUI, TanStack Query, Zustand, i18n (English, Filipino, Spanish, Arabic)
Mobile	Expo, React Native, Expo Router, expo-updates
Services	ClamAV (virus scan), Whisper (speech to text), Mailpit (development mail), Elasticsearch, Graphiti
Email	Resend or SMTP
Testing	Vitest (backend), Node test and end-to-end scripts (mobile)
CI/CD	GitHub Actions: build and test, publish Docker images on main, build Android APK


Getting Started

Prerequisites: Node.js 22, a MySQL or MariaDB server, and optionally Docker with Compose 2.24 or later.


The Binder backend depends on the shared platform, so build admin/backend first.


# 1. Shared platform
cd admin/backend
cp .env.example .env            # set JWT_SECRET, DATABASE_URL, FILES_KEY
npm ci
npm run build
npm run prisma:deploy           # apply migrations
npm run prisma:seed             # base data

# 2. Binder backend
cd ../../binder/backend
cp .env.example .env            # JWT_SECRET must match the frontend
npm ci
npm run build
npm test
npm run dev                     # http://localhost:4002

# 3. Binder web app
cd ../frontend
cp .env.example .env
npm ci
npm run dev                     # http://localhost:4321

# 4. Mobile app
cd ../mobile
npm ci
npx expo start                  # set EXPO_PUBLIC_API_URL to the backend address

Docker: from binder/, run docker compose up -d --build. This needs backend/.env and the admin folder beside it, and starts the backend with Whisper, ClamAV and Mailpit.



Generate FILES_KEY with openssl rand -base64 32 and keep a copy off the server. Without it, encrypted data cannot be read again.



Common scripts

Location	Command	Purpose
admin/backend	npm run prisma:seed:binder	Sample Binder data
admin/backend	npm run prisma:seed:all	All sample data sets
binder/backend	npm run seed:family	Seed a family account
binder/backend	npm test	Backend tests
binder/mobile	npm test, npm run typecheck, npm run e2e	Unit tests, type check, end-to-end checks


Project Status


The curriculum outcomes and A³ criteria are drafts for OLPMC teachers to calibrate.

Decisions pending with OLPMC:
D-1: rename criterion levels or move the Proficient cutoff
D-2: whether to pilot the social-needs lens
D-3: who may assign a lens
D-4: teacher visibility of labels
D-5: the personality sheet
D-6: Casa and ILC scope
D-7: how Struggler, Star and Streamliner relate to the A³ bands
D-8: parent consent wording

Still to supply: the DepEd competency list, the Filipino core curriculum, MLCAT domain assignments and the MLCAT integration contract.

Code comments refer to planning files under docs/ (BINDER-PLAN.md, SERVICES-PLAN.md, DATABASE-SPLIT-PLAN.md, SECURITY-PHASES.md, BACKUPS.md, MOBILE-PLAN.md) that are not in this repository.

Learner names in sample data are fictitious.



Safety and Ethics


No AI assigns a profile, personality or lens. AI may only draft observation text.

Profiles and labels are never shown to learners.

Behavior is read as communication. The guiding question is "what has happened to you?", not "what is wrong with you?".

An elevated screening result is a reason to look closer, not a conclusion about the child.



Credits and License

Prepared by MindLink Connect for OLPMC. The six social needs come from Chase Hughes' Six-Minute X-Ray. The spec notes it relied on secondary summaries and that nothing has been validated for children.


Released under the terms in LICENSE.

