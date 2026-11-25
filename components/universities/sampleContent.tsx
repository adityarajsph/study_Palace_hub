/**
 * Sample content (written about Samara State Medical University) of the six components whose defaults are
 * only that university's facts: accreditation, FMGE classes, MBBS duration, fee structure, faculty, events.
 *
 * Each component re-exports its object as `DEFAULT_CONTENT` (unchanged: same text, icons and images). It lives
 * here, in a module without "use client", so server code can read it too: the public university route uses it
 * to leave the stored sample content of inherited pages out of the page (see `inheritedContent.ts`).
 */
import bgDoctorImg from "@/public/bg-doctor.jpg";
import { BadgeCheck, BookOpen, Building2, CalendarCheck, Globe, GraduationCap, Target, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

const WFME_ICON: ReactNode = (
    <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-teal-100">
        <BadgeCheck className="h-6 w-6 text-teal-500" aria-hidden="true" />
    </span>
);

const IAAR_ICON: ReactNode = (
    <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-sky-100">
        <Building2 className="h-6 w-6 text-sky-400" aria-hidden="true" />
    </span>
);

const featureIcon = (Icon: LucideIcon) => <Icon className="h-4 w-4 text-teal-500" aria-hidden="true" />;

/** Sample content of `accreditation.tsx` (its DEFAULT_CONTENT). */
export const ACCREDITATION_SAMPLE_CONTENT = {
    anchorId: "accreditation",
    sectionLabel: "Recognition and accreditation",
    eyebrow: "Global Standards",
    heading: "Recognition & Accreditation",
    paragraphs: [
        "Samara State Medical University (SamSMU) holds strong international recognition due to its high academic standards and globally accepted medical education system.",
    ],
    quote:
        "With this dual accreditation system, graduates from SemSMU are eligible to practice in various countries, as the acceptance of their degree is significantly improved.",
    checklistLabel:
        "Practicing medicine in different countries (after required licensing exam):",
    checklist: [
        "Pursue postgraduate medical studies abroad",
        "Securing better international career opportunities",
    ],
    cards: [
        {
            title: "WFME Accredited",
            description:
                "Accredited by the World Federation of Medical Education (WFME), meeting international standards comparable to global medical schools.",
            icon: WFME_ICON,
        },
        {
            title: "IAAR/NAAR Recognized",
            description:
                "Ensuring medical degrees are aligned with European education standards, improving degree acceptance worldwide.",
            icon: IAAR_ICON,
        },
    ],
    highlightTitle: "Global Career Pathway (USA & Canada)",
    highlightText:
        "Accreditation also emphasizes the importance of qualifying your qualifications recognized in various countries. Furthermore, the WFME accreditation qualifies graduates to pursue the Educational Commission for Foreign Medical Graduates (ECFMG) certification, which is a prerequisite for medical careers in the USA and Canada. Graduates can also potentially apply for United States Medical Licensing Examination (USMLE), which is a crucial step for medical licensure in the USA.",
    highlightIcon: (
        <span className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-white shadow-sm ring-1 ring-teal-100">
            <GraduationCap className="h-5 w-5 text-teal-500" aria-hidden="true" />
        </span>
    ),
};

/** Sample content of `fmgeClasses.tsx` (its DEFAULT_CONTENT). */
export const FMGE_SAMPLE_CONTENT = {
    anchorId: "fmge-classes",
    sectionLabel: "FMGE Classes",
    title: "FMGE Classes at Samara State Medical University",
    intro: "FMGE Classes at Samara State Medical University help Indian students pursuing MBBS in Russia prepare effectively for the FMGE exam.",
    features: [
        { label: "FMGE focused syllabus", icon: featureIcon(BookOpen) },
        { label: "Weekly & Monthly mock tests", icon: featureIcon(CalendarCheck) },
        { label: "Revision & exam strategy", icon: featureIcon(Target) },
    ],
    quote: "Structured guidance for better FMGE results.",
    videoUrl: "https://www.youtube.com/embed/GQE1qhbj-ag?rel=0&modestbranding=1", // TODO: paste the real YouTube watch/embed URL here (or pass via prop on the page)
    videoTitle: "FMGE Classes at Samara State Medical University",
    videoCaption: "FMGE Classes at Samara State Medical University",
    videoPoster: bgDoctorImg,
    pathwaysTitle: "Global Career Pathways",
    pathwaysParagraphs: [
        "Furthermore, the WFME accreditation qualifies graduates to pursue the Educational Commission for Foreign Medical Graduates (ECFMG) certification, which is a prerequisite for medical careers in the USA and Canada. Accreditation also emphasizes the importance of qualifying your qualifications recognized in various countries.",
        "Graduates can also potentially apply for United States Medical Licensing Examination USMLE, which is a crucial step for medical license in the USA.",
    ],
    standardsLabel: "International standards",
    standardsIcon: (
        <span className="flex h-7 w-7 flex-none items-center justify-center rounded-full bg-teal-500 text-white">
            <Globe className="h-4 w-4" aria-hidden="true" />
        </span>
    ),
};

/** Sample content of `duration.tsx` (its DEFAULT_CONTENT). */
export const DURATION_SAMPLE_CONTENT = {
    anchorId: "mbbs-duration",
    sectionLabel: "Duration of MBBS at Samara State Medical University",
    titleGreen: "Duration Of MBBS At",
    titleBlue: "Samara State Medical University",
    totalLabel: "Total Duration",
    totalDuration: "6",
    totalUnit: "Years",
    cardTitle: "Duration of MBBS at Samara State University, Russia",
    cardIntro:
        "The total duration of the MBBS course at Samara State Medical University is 6 years.",
    stages: [
        {
            duration: "5 YEARS",
            title: "Theoretical + practical medical training",
            description: "Academic study",
            label: "Academic study",
            color: "#2f6dff",
        },
        {
            duration: "1 YEAR",
            title: "Clinical practice",
            description: "Compulsory internship",
            label: "Compulsory internship",
            color: "#ff7a18",
        },
    ],
};

/** Sample content of `feesStructure.tsx` (its DEFAULT_CONTENT). */
export const FEES_SAMPLE_CONTENT = {
    sectionLabel: "University fee structure",
    titleGreen: "Samara State",
    titleBlue: "Medical University Fee 2026",
    cards: [
        {
            year: "1st Year",
            tag: "First Year",
            rows: [
                { label: "Tuition Fee", value: "4,50,000 RUB" },
                { label: "Accommodation", value: "22,000 RUB" },
                { label: "Medical & Visa", value: "25,000 RUB" },
                { label: "Admin Charges", value: "1400 USD" },
            ],
            total: "5,07,000 RUB + 1400 USD",
            highlight: true,
        },
        {
            year: "2nd Year",
            rows: [
                { label: "Tuition Fee", value: "4,50,000 RUB" },
                { label: "Accommodation", value: "—" },
                { label: "Medical & Visa", value: "PCC Only" },
                { label: "Admin Charges", value: "N/A" },
            ],
            total: "4,50,000 RUB",
        },
        {
            year: "3rd Year",
            rows: [
                { label: "Tuition Fee", value: "4,50,000 RUB" },
                { label: "Accommodation", value: "—" },
                { label: "Medical & Visa", value: "PCC Only" },
                { label: "Admin Charges", value: "N/A" },
            ],
            total: "4,50,000 RUB",
        },
        {
            year: "4th Year",
            rows: [
                { label: "Tuition Fee", value: "4,50,000 RUB" },
                { label: "Accommodation", value: "—" },
                { label: "Medical & Visa", value: "PCC Only" },
                { label: "Admin Charges", value: "N/A" },
            ],
            total: "4,50,000 RUB",
        },
        {
            year: "5th Year",
            rows: [
                { label: "Tuition Fee", value: "4,50,000 RUB" },
                { label: "Accommodation", value: "—" },
                { label: "Medical & Visa", value: "PCC Only" },
                { label: "Admin Charges", value: "N/A" },
            ],
            total: "4,50,000 RUB",
        },
        {
            year: "6th Year",
            rows: [
                { label: "Tuition Fee", value: "4,50,000 RUB" },
                { label: "Accommodation", value: "—" },
                { label: "Medical & Visa", value: "PCC Only" },
                { label: "Admin Charges", value: "N/A" },
            ],
            total: "4,50,000 RUB",
        },
    ],
    approxLabel: "Approx. 6 years",
    approxTotal: "27,57,000 RUB + 1400 USD",
    messChargeNote: "Mess Charge = 1200$ for 1st Year only",
};

/** Sample content of `faculty.tsx` (its DEFAULT_CONTENT). */
export const FACULTY_SAMPLE_CONTENT = {
    sectionLabel: "University faculties",
    title: "Faculty of Samara State Medical University, Russia",
    intro:
        "The Faculty of Samara State Medical University offers comprehensive MBBS programs with experienced faculty dedicated to student success.",
    items: [
        { label: "General Medicine" },
        { label: "Institute of Pediatrics" },
        { label: "Institute of Pharmacy" },
        { label: "Institute of Dentistry" },
        { label: "The adapted physical education center" },
        { label: "The faculty of Sports Medicine" },
        { label: "Institute of Nursing Education" },
        { label: "Pre-university education" },
        { label: "The faculty of Clinical Psychology" },
        { label: "Faculty for foreign students" },
    ],
};

/** Sample content of `events.tsx` (its DEFAULT_CONTENT). */
export const EVENTS_SAMPLE_CONTENT = {
    sectionLabel: "University event highlights",
    titleMain: "Rythm 3.0 2026 – Relive the",
    titleAccent: "Most Electrifying Freshers' Night",
    paragraphs: [
        "Rythm 3.0 – 2025 Freshers' Party, hosted by Study Palace Hub & others, turned into an electrifying celebration of new beginnings with an incredible crowd of 500+ Indian students. The evening was filled with energy, enthusiasm, and unforgettable moments, creating a grand welcome for the newest batch.",
        "The night sparkled with DJ beats, dance, engaging games, and spectacular stage performances. Special gratitude goes to our dedicated senior volunteers and team members who set up a perfect platform for freshers to interact, bond, and step into their academic journey with confidence, fun, and unity.",
        "Rythm 3.0 – 2026 not only brought smiles and memories but also built friendships that will last throughout the upcoming medical years. A night that truly marked the start of an exciting chapter!",
    ],
    // TODO: swap for this university's real event photo (CMS override works too)
    eventImageSrc: "/home/partyone.webp",
    imageAlt: "Students celebrating at the freshers party",
    eventItems: [],
};
