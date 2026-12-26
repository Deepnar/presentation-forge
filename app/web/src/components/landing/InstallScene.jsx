import InstallSteps from "../InstallSteps.jsx";

// Where the public page leads: the trial shows Forge, this gets it.
export default function InstallScene() {
  return (
    <section id="get" className="mx-auto grid max-w-7xl gap-12 px-5 py-28 sm:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:gap-20">
      <div>
        <h2 className="font-display uppercase leading-[0.92] text-fg" style={{ fontSize: "clamp(2.6rem, 7vw, 6rem)" }}>Run it <span className="block text-ember-ink">yourself.</span></h2>
        <p className="mt-6 max-w-md text-[18px] leading-relaxed text-fg-muted">The trial shows how Forge works. To make decks on your own subjects, run it on your own computer: free, open source, and your work stays with you.</p>
      </div>
      <InstallSteps />
    </section>
  );
}
