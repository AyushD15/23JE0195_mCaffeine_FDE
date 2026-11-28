const steps = [
  { number: "01", title: "Create", detail: "Capture the order details" },
  { number: "02", title: "Review", detail: "Check the numbers and document" },
  { number: "03", title: "Decide", detail: "Route it to the right approver" },
  { number: "04", title: "Record", detail: "Keep a clear action history" },
];

export default function Home() {
  return (
    <main className="min-h-screen overflow-hidden">
      <header className="mx-auto flex max-w-7xl items-center justify-between px-6 py-6 lg:px-10">
        <a href="#home" className="flex items-center gap-3" aria-label="PEP Brands home">
          <span className="grid size-10 place-items-center rounded-xl bg-[#174d39] text-sm font-bold tracking-tight text-white">PEP</span>
          <span className="text-sm font-semibold tracking-wide">BRANDS <span className="font-normal text-[#78847b]">/ OPERATIONS</span></span>
        </a>
        <a href="#workflow" className="hidden text-sm font-medium text-[#53635a] transition hover:text-[#174d39] sm:block">How it works <span aria-hidden="true">↗</span></a>
      </header>

      <section id="home" className="mx-auto grid max-w-7xl items-center gap-14 px-6 pb-20 pt-12 lg:grid-cols-[1.08fr_0.92fr] lg:px-10 lg:pb-28 lg:pt-20">
        <div>
          <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-[#dce5dc] bg-white/70 px-3.5 py-2 text-xs font-semibold uppercase tracking-[0.14em] text-[#456251]">
            <span className="size-2 rounded-full bg-[#8bb54b]" /> Purchase order workspace
          </div>
          <h1 className="max-w-2xl text-5xl font-semibold leading-[1.07] tracking-[-0.055em] sm:text-6xl lg:text-[4.5rem]">
            Good decisions start with a <span className="text-[#527e43]">clear order.</span>
          </h1>
          <p className="mt-7 max-w-xl text-lg leading-8 text-[#66746b]">
            A simpler, more reliable way for PEP Brands teams to prepare purchase orders and move them through review.
          </p>
          <a href="#workflow" className="mt-9 inline-flex items-center gap-3 rounded-full bg-[#174d39] px-6 py-3.5 text-sm font-semibold text-white transition hover:bg-[#103a2b]">
            Explore the workflow <span aria-hidden="true">↓</span>
          </a>
          <p className="mt-5 text-xs text-[#77837b]">Application foundation in progress</p>
        </div>

        <div className="relative mx-auto w-full max-w-[520px]">
          <div className="absolute -right-8 -top-10 size-40 rounded-full bg-[#e6efc8] blur-3xl" />
          <div className="absolute -bottom-10 -left-8 size-44 rounded-full bg-[#dcebe1] blur-3xl" />
          <div className="relative rounded-[2rem] border border-white bg-white p-6 shadow-[0_28px_80px_-38px_rgba(23,55,38,0.32)] sm:p-8">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#809086]">A considered process</p>
                <h2 className="mt-2 text-xl font-semibold tracking-tight">From request to record</h2>
              </div>
              <span className="grid size-11 place-items-center rounded-2xl bg-[#f0f5e4] text-xl text-[#527e43]" aria-hidden="true">✳</span>
            </div>
            <div className="mt-8 space-y-3">
              {steps.map((step, index) => (
                <div key={step.number} className="flex items-center gap-4 rounded-2xl border border-[#edf0eb] px-4 py-4">
                  <span className={`grid size-10 shrink-0 place-items-center rounded-xl text-xs font-bold ${index === 0 ? "bg-[#174d39] text-white" : "bg-[#f2f4ef] text-[#738077]"}`}>{step.number}</span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{step.title}</p>
                    <p className="mt-0.5 text-sm text-[#78847b]">{step.detail}</p>
                  </div>
                  {index < steps.length - 1 && <span className="text-[#a2ada4]" aria-hidden="true">→</span>}
                </div>
              ))}
            </div>
            <div className="mt-5 rounded-2xl bg-[#f5f7f1] px-4 py-3.5 text-sm leading-6 text-[#627166]">
              Each step has a clear owner, a clear outcome, and a record to refer back to.
            </div>
          </div>
        </div>
      </section>

      <section id="workflow" className="border-y border-[#e5e9e2] bg-white/65">
        <div className="mx-auto grid max-w-7xl gap-8 px-6 py-10 sm:grid-cols-3 lg:px-10">
          <div><p className="text-xs font-semibold uppercase tracking-[0.15em] text-[#7c8b80]">01 / Prepare</p><p className="mt-2 font-medium">Bring order details together</p></div>
          <div><p className="text-xs font-semibold uppercase tracking-[0.15em] text-[#7c8b80]">02 / Review</p><p className="mt-2 font-medium">Give Finance a clear decision point</p></div>
          <div><p className="text-xs font-semibold uppercase tracking-[0.15em] text-[#7c8b80]">03 / Keep track</p><p className="mt-2 font-medium">Make actions easy to follow</p></div>
        </div>
      </section>

      <footer className="mx-auto flex max-w-7xl flex-col gap-2 px-6 py-8 text-xs text-[#7b877e] sm:flex-row sm:items-center sm:justify-between lg:px-10">
        <span>PEP Brands · Purchase Order Management</span>
        <span>Secure workflow foundation · Built for clear operations</span>
      </footer>
    </main>
  );
}
