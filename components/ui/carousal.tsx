"use client";

import { Children, useState, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/utils";

interface CarouselProps {
  children: React.ReactNode;
  itemsPerSlide?: number;
  autoPlay?: boolean;
  autoPlayInterval?: number;
  /** Arrows beside the card row on wide screens, and below it (beside the dots) on narrower ones. */
  outsideArrows?: boolean;
}

export default function Carousel({
  children,
  itemsPerSlide = 1,
  autoPlay = false,
  autoPlayInterval = 4000,
  outsideArrows = false,
}: CarouselProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isTransitioning, setIsTransitioning] = useState(false);
  // Flatten mapped arrays and drop `false`/null children, so each card is one item (not one array per item).
  const items = Children.toArray(children);
  const totalSlides = Math.ceil(items.length / itemsPerSlide);

// Outside: the card row is inset 32px from the wrapper, so a 48px arrow with 20px clearance sits 36px outside it.
// Below 1360px there is no room beside the cards; the arrows move under the cards, at the dots' height.
// Outside arrows: at most 36px outside the container, never past the viewport edge (with larger default text the
// rem-based max-w-7xl container can fill the viewport, which pushed the arrows off-screen).
const left = outsideArrows ? "left-[max(-36px,calc((100%_-_100vw)/2_+_4px))] top-[calc(50%_-_16px)] max-[1359px]:left-0 max-[1359px]:top-auto max-[1359px]:bottom-0 max-[1359px]:translate-y-0" : "left-0 sm:left-2 top-1/2 ";
const right = outsideArrows ? "right-[max(-36px,calc((100%_-_100vw)/2_+_4px))] top-[calc(50%_-_16px)] max-[1359px]:right-0 max-[1359px]:top-auto max-[1359px]:bottom-0 max-[1359px]:translate-y-0" : "right-2 top-1/2 ";
  const goToNext = useCallback(() => {
    if (isTransitioning) return;
    setIsTransitioning(true);
    setCurrentIndex((prev) => (prev + 1) % totalSlides);
    setTimeout(() => setIsTransitioning(false), 500);
  }, [isTransitioning, totalSlides]);

  const goToPrev = useCallback(() => {
    if (isTransitioning) return;
    setIsTransitioning(true);
    setCurrentIndex((prev) => (prev - 1 + totalSlides) % totalSlides);
    setTimeout(() => setIsTransitioning(false), 500);
  }, [isTransitioning, totalSlides]);

  useEffect(() => {
    if (!autoPlay) return;
    const interval = setInterval(goToNext, autoPlayInterval);
    return () => clearInterval(interval);
  }, [autoPlay, autoPlayInterval, goToNext]);

  return (
    <div className={cn("relative w-full max-w-7xl mx-auto px-4", outsideArrows && "max-[1359px]:pb-14")}>
      {/* Navigation Buttons */}
         {/* ── Navigation Buttons (Andar shift kiye hain) ── */}
        <Button
          size="icon"
          variant="brand"
          shape="pill"
          onClick={goToPrev}
          disabled={isTransitioning}
          className={cn("absolute z-20 -translate-y-1/2 text-gray-100 hover:scale-110 sm:size-12", left)}
          aria-label="Previous"
        >
          <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 sm:h-6 sm:w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
        </Button>

        <Button
          size="icon"
          variant="brand"
          shape="pill"
          onClick={goToNext}
          disabled={isTransitioning}
          className={cn("absolute z-20 -translate-y-1/2 text-gray-100 hover:scale-110 sm:size-12", right)}
          aria-label="Next"
        >
          <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 sm:h-6 sm:w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
          </svg>
        </Button>

      {/* Carousel Container */}
      <div className="overflow-hidden rounded-2xl">
        <div
          className="flex transition-transform duration-500 ease-in-out"
          style={{
            transform: `translateX(-${currentIndex * 100}%)`,
          }}
        >
          {Array.from({ length: totalSlides }).map((_, slideIdx) => (
            <div key={slideIdx} className="w-full shrink-0">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 px-4">
                {items
                  .slice(slideIdx * itemsPerSlide, (slideIdx + 1) * itemsPerSlide)
                  .map((child, childIdx) => (
                    <div key={childIdx} className="w-full min-w-0">
                      {child}
                    </div>
                  ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Dots */}
      <div className="flex justify-center gap-2 mt-6">
        {Array.from({ length: totalSlides }).map((_, idx) => (
          <Button
            variant="unstyled"
            size="bare"
            shape="pill"
            aria-label={`Go to slide ${idx + 1}`}
            key={idx}
            onClick={() => {
              if (!isTransitioning) {
                setIsTransitioning(true);
                setCurrentIndex(idx);
                setTimeout(() => setIsTransitioning(false), 500);
              }
            }}
            className={cn(
              "h-2 rounded-full duration-300",
              idx === currentIndex
                ? "w-8 bg-brand-green"
                : "w-2 bg-gray-300 hover:bg-gray-400",
            )}
          />
        ))}
      </div>
    </div>
  );
}