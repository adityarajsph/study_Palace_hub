// Google Maps embed of the StudyPalace Hub office (its frame origins are allowed by frame-src in next.config.ts).
const MAP_EMBED_URL =
  "https://maps.google.com/maps?width=674&height=605&hl=en&q=study%20palace%20hub&t=&z=13&ie=UTF8&iwloc=B&output=embed";

export default function LocationMap() {
  return (
    <section className="w-full px-0 py-8 sm:px-4 lg:px-10 lg:py-12">
      <div className="mx-auto flex max-w-300 flex-col gap-8">
        {/* <div className="flex flex-col gap-3 text-center">
          <p
            className="m-0 text-sm font-semibold uppercase tracking-[0.22em] text-brand-blue"
            style={{ fontFamily: "'Poppins', sans-serif" }}
          >
            Find us across India
          </p>
          <h2
            className="m-0 text-3xl font-bold text-[#00142d] sm:text-4xl"
            style={{ fontFamily: "'Poppins', sans-serif" }}
          >
            Our Locations
          </h2>
          <p
            className="mx-auto m-0 max-w-175 text-sm leading-6 text-[#606c83] sm:text-base"
            style={{ fontFamily: "'Inter', sans-serif" }}
          >
            Connect with our team at one of our offices and counselling
            centres across India.
          </p>
        </div> */}

        <div
          className="relative isolate min-h-105 overflow-hidden rounded-4xl border border-white/80 bg-[#edf4f1] shadow-[0_18px_55px_rgba(41,87,105,0.16)] sm:min-h-135 lg:min-h-155"
          >
          <iframe
            src={MAP_EMBED_URL}
            title="Study Palace Hub Location"
            width="100%"
            height="100%"
            loading="lazy"
            allowFullScreen
            className="absolute inset-0 size-full border-0"
          />
        </div>
      </div>
    </section>
  );
}
