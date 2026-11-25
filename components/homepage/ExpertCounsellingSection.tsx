"use client";

import type { StaticImageData } from "next/image";
import OptionalImage from "@/components/ui/OptionalImage";
import { useEffect, useRef, useState } from "react";
import LocationMap from "../about-us/LocationMap";
import FormCard from "../ui/form";

// Editable content (CMS). The eyebrow, heading and aeroplane image only render for type="flight";
// the form (FormCard) and the map (LocationMap, type="location") are not editable here.
export const DEFAULT_CONTENT = {
    eyebrow: "Admissions Open 2026-27",
    title: "Get Expert Counselling for MBBS admission!",
    flightImage: "/home/flight.svg",
    flightImageAlt: "Airplane taking off abroad",
    capImage: "/home/cap.svg",
    capImageAlt: "Graduation cap",
};

export type ExpertCounsellingSectionProps = {
    type: "flight" | "location";
    eyebrow?: string;
    title?: string;
    flightImage?: string | StaticImageData;
    flightImageAlt?: string;
    capImage?: string | StaticImageData;
    capImageAlt?: string;
}
export default function ExpertCounsellingSection({
    type,
    eyebrow = DEFAULT_CONTENT.eyebrow,
    title = DEFAULT_CONTENT.title,
    flightImage = DEFAULT_CONTENT.flightImage,
    flightImageAlt = DEFAULT_CONTENT.flightImageAlt,
    capImage = DEFAULT_CONTENT.capImage,
    capImageAlt = DEFAULT_CONTENT.capImageAlt,
}: ExpertCounsellingSectionProps) {
    const sectionRef = useRef(null);
    const [visible, setVisible] = useState(false);
    const [showCap, setShowCap] = useState(false);

    useEffect(() => {
        const observer = new IntersectionObserver(
            ([entry]) => {
                if (entry.isIntersecting) {
                    setVisible(true);
                }
            },
            { threshold: 0.15 }
        );

        if (sectionRef.current) observer.observe(sectionRef.current);
        return () => observer.disconnect();
    }, []);

    useEffect(() => {
        if (visible) {
            const timer = setTimeout(() => setShowCap(true), 900);
            return () => clearTimeout(timer);
        }
    }, [visible]);

    return (
        <>
            <style>{`
        @keyframes slideInLeft {
                    from { transform: translateX(-80px); opacity: 0; }
                    to   { transform: translateX(0);     opacity: 1; }
                }
                @keyframes slideInBottom {
                    from { transform: translateY(60px); opacity: 0; }
                    to   { transform: translateY(0);    opacity: 1; }
                }
                @keyframes slideInRight {
                    from { transform: translateX(80px); opacity: 0; }
                    to   { transform: translateX(0);    opacity: 1; }
                }
                @keyframes dropInRight {
                    from { transform: translateX(60px) rotate(-5.28deg); opacity: 0; }
                    to   { transform: translateX(0)    rotate(-5.28deg); opacity: 1; }
                }
                .anim-flight { opacity: 0; }
                .anim-flight.visible { animation: slideInLeft 1.6s
                 cubic-bezier(0.16, 1, 0.3, 1) forwards; }
                .anim-form { opacity: 0; }
                .anim-form.visible { animation: slideInBottom 1.4s cubic-bezier(0.16, 1, 0.3, 1) 0.25s forwards; }
                .anim-title { opacity: 0; }
                .anim-title.visible { animation: slideInRight 1.3s cubic-bezier(0.16, 1, 0.3, 1) 0.15s forwards; }
                .anim-cap { opacity: 0; }
                .anim-cap.visible { animation: dropInRight 1.1s cubic-bezier(0.34, 1.4, 0.64, 1) forwards; }
            `}</style>

            <section
                ref={sectionRef}
                className="relative w-full overflow-hidden bg-linear-to-b from-[#0e2c47] via-[#0f2858] to-[#143274] py-10 sm:py-14 lg:py-16"
            >
                {/* Background lighting accents */}
                <div className="absolute inset-0 pointer-events-none z-0">
                    <div
                        className="absolute top-0 right-1/4 w-125 h-125 rounded-full blur-3xl opacity-25"
                        style={{ background: "radial-gradient(circle, #00923F 0%, transparent 70%)" }}
                    />
                    <div
                        className="absolute bottom-0 right-0 w-150 h-100 rounded-full blur-3xl opacity-20"
                        style={{ background: "radial-gradient(circle, #3163FF 0%, transparent 70%)" }}
                    />
                </div>

                {/* Main Content Container - 2 Column on desktop, adjacent to aeroplane */}
                <div className="relative z-10 max-w-370 mx-auto px-4
                 sm:px-6 lg:px-8">
                    <div className="flex flex-col lg:flex-row items-center justify-between gap-8 lg:gap-6 xl:gap-10">

                        {/* LEFT: Airplane & Visual Stage */}
                      {
                      type=="flight" && 
                      (  <div className="w-full lg:w-[54%] flex flex-col 
                        items-center lg:items-start relative">
                            {/* Heading above plane on mobile / top of left col */}
                            <div className={`w-full text-center lg:text-left mb-4 sm:mb-6 anim-title${visible ? " visible" : ""}`}>
                                <p className="text-emerald-400 font-semibold
                                 text-xs sm:text-sm tracking-widest
                                  uppercase mb-2">
                                    {eyebrow}
                                </p>
                                <h2
                                    className="text-white font-normal max-w-xl mx-auto lg:mx-0"
                                    style={{
                                        fontFamily: "'DM Serif Display', serif",
                                        fontSize: "clamp(26px, 2.7vw, 44px)",
                                        lineHeight: "1.2",
                                    }}
                                >
                                    {title}
                                </h2>
                            </div>

                            {/* Aeroplane Graphics */}
                            <div className="relative w-full max-w-155lg:max-w-none flex items-center justify-center">
                                {/* Soft flight glow background */}
                                <div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-30">
                                    <div className="w-[85%] h-[85%] rounded-full bg-cyan-400/20 blur-2xl" />
                                </div>

                                <div className={`w-full ml-10
                                     relative anim-flight${visible ? " visible" : ""}`}>
                                    <OptionalImage
                                        src={flightImage}
                                        fallback={DEFAULT_CONTENT.flightImage}
                                        alt={flightImageAlt}
                                        width={780}
                                        height={600}
                                        className="w-full h-auto object-contain drop-shadow-2xl transition-transform duration-700 hover:scale-102"
                                        // Mid-page illustration: lazy (next/image default). It used to be marked
                                        // priority, which preloaded it on every visit.
                                    />
                                </div>
                            </div>
                        </div>) 
                        }

                        {
                         type=="location" && (
                                <>
                                    <LocationMap />
                                </>
                            )
                        }

                        {/* RIGHT: Form placed higher up, adjacent to the aeroplane */}
                        <div className="w-full lg:w-[46%] max-w-145 mx-auto lg:mx-0 relative">
                            {/* Graduation Cap floating on top right of form */}
                            <div
                                className={`absolute -top-10 sm:-top-12 -right-3 sm:-right-4 w-20 h-20 sm:w-28 sm:h-28 pointer-events-none z-30 anim-cap${showCap ? " visible" : ""}`}
                            >
                                <OptionalImage
                                    src={capImage}
                                    fallback={DEFAULT_CONTENT.capImage}
                                    alt={capImageAlt}
                                    width={165}
                                    height={165}
                                    className="w-full h-full object-contain drop-shadow-xl"
                                    style={{ transform: "rotate(-5.28deg)" }}
                                    priority
                                />
                            </div>

                            {/* Form Card */}
                            
                            <FormCard visible={visible} />
                        </div>

                    </div>
                </div>
            </section>
        </>
    );
}
