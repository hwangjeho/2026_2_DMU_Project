const features = [
  "빠른 개발",
  "유연한 구조",
  "매끄러운 화면",
];

export default function Home() {
  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,_rgba(99,102,241,0.22),_transparent_40%),linear-gradient(135deg,_#020617_0%,_#0f172a_45%,_#111827_100%)] text-slate-50">
      <main className="mx-auto flex min-h-screen max-w-6xl items-center px-6 py-16 sm:px-10 lg:px-12">
        <section className="grid w-full items-center gap-12 lg:grid-cols-[1.1fr_0.9fr]">
          <div className="space-y-8">
            <span className="inline-flex items-center rounded-full border border-indigo-400/40 bg-indigo-500/10 px-3 py-1 text-sm font-medium text-indigo-200">
              Welcome to My App
            </span>

            <div className="space-y-5">
              <h1 className="text-4xl font-black tracking-tight text-white sm:text-5xl lg:text-6xl">
                시작이 반이다.
                <span className="block text-indigo-400">당신의 서비스를 보여주세요.</span>
              </h1>
              <p className="max-w-xl text-lg leading-8 text-slate-300">
                깔끔한 디자인과 빠른 사용자 경험을 중심으로, 첫 화면에서 브랜드와 가치를 바로 전달할 수 있도록 구성하였습니다.
              </p>
            </div>

            <div className="flex flex-col gap-4 sm:flex-row">
              <a
                href="#"
                className="inline-flex items-center justify-center rounded-full bg-indigo-500 px-6 py-3 text-base font-semibold text-white shadow-lg shadow-indigo-500/30 transition hover:bg-indigo-400"
              >
                시작하기
              </a>
              <a
                href="#"
                className="inline-flex items-center justify-center rounded-full border border-slate-700 bg-slate-900/60 px-6 py-3 text-base font-semibold text-slate-200 transition hover:border-slate-500 hover:bg-slate-800"
              >
                자세히 보기
              </a>
            </div>

            <ul className="flex flex-wrap gap-3 pt-2 text-sm text-slate-300">
              {features.map((feature) => (
                <li
                  key={feature}
                  className="rounded-full border border-slate-700 bg-slate-900/60 px-3 py-1.5"
                >
                  {feature}
                </li>
              ))}
            </ul>
          </div>

          <div className="relative">
            <div className="absolute inset-0 -z-10 rounded-[2rem] bg-indigo-500/20 blur-3xl" />
            <div className="rounded-[2rem] border border-slate-700 bg-slate-900/70 p-6 shadow-2xl shadow-slate-950/50 backdrop-blur-sm">
              <div className="mb-6 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="h-3 w-3 rounded-full bg-red-400" />
                  <span className="h-3 w-3 rounded-full bg-yellow-400" />
                  <span className="h-3 w-3 rounded-full bg-green-400" />
                </div>
                <span className="rounded-full border border-slate-600 px-2 py-1 text-xs text-slate-300">
                  dashboard
                </span>
              </div>

              <div className="space-y-5">
                <div className="rounded-2xl bg-slate-800/80 p-5">
                  <p className="text-sm text-slate-400">이번 달 성장률</p>
                  <div className="mt-3 flex items-end justify-between gap-4">
                    <span className="text-3xl font-bold text-white">+24.8%</span>
                    <span className="rounded-full bg-emerald-500/15 px-2 py-1 text-xs font-medium text-emerald-300">
                      +12.3%
                    </span>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="rounded-2xl border border-slate-700 bg-slate-800/80 p-4">
                    <p className="text-sm text-slate-400">활성 사용자</p>
                    <p className="mt-2 text-2xl font-bold text-white">14.6K</p>
                  </div>
                  <div className="rounded-2xl border border-slate-700 bg-slate-800/80 p-4">
                    <p className="text-sm text-slate-400">주문 수</p>
                    <p className="mt-2 text-2xl font-bold text-white">2.4K</p>
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-700 bg-slate-800/80 p-4">
                  <div className="mb-3 flex items-center justify-between">
                    <p className="text-sm text-slate-400">실적 추이</p>
                    <p className="text-xs text-indigo-300">Q3</p>
                  </div>
                  <div className="flex h-20 items-end gap-2">
                    {[40, 55, 52, 68, 82, 96].map((height, index) => (
                      <span
                        key={index}
                        className="flex-1 rounded-t-xl bg-gradient-to-t from-indigo-500 to-cyan-400"
                        style={{ height: `${height}%` }}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
