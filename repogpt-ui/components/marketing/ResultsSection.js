import { Container, Eyebrow } from "@/components/brand";
import { EVAL_TABLE_ROWS, LINKS } from "@/lib/marketingContent";

export default function ResultsSection() {
  return (
    <section
      id="results"
      className="bg-[#F5F3EF] text-[#0A0A0A] py-16 sm:py-24 border-b border-[#E5E2DC]"
    >
      <Container>
        <div className="max-w-[680px] mb-10 space-y-3">
          <Eyebrow tone="accent">How we measured</Eyebrow>
          <h2 className="brand-type-48 text-[#0A0A0A]">
            Honest benchmark numbers, including what needs work.
          </h2>
          <p className="brand-type-16 brand-text-secondary">
            Evaluated on our Day 9 benchmark dataset (35 answerable queries across RepoGPT code and PDFs, 43 judge-scored responses including 8 unanswerable refusal tests).
          </p>
        </div>

        <div className="bg-white border border-[#E5E2DC] rounded-[16px] shadow-[0_2px_8px_rgba(10,10,10,0.06)] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5E2DC] bg-[#F5F3EF]/60">
                  <th
                    scope="col"
                    className="py-3.5 px-5 font-brand-mono brand-type-13 text-[#6B6B6B] font-medium"
                  >
                    Metric
                  </th>
                  <th
                    scope="col"
                    className="py-3.5 px-5 font-brand-mono brand-type-13 text-[#6B6B6B] font-medium"
                  >
                    Measured
                  </th>
                  <th
                    scope="col"
                    className="py-3.5 px-5 font-brand-mono brand-type-13 text-[#6B6B6B] font-medium"
                  >
                    Sample / Scope
                  </th>
                  <th
                    scope="col"
                    className="py-3.5 px-5 font-brand-mono brand-type-13 text-[#6B6B6B] font-medium"
                  >
                    What it means
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E2DC]">
                {EVAL_TABLE_ROWS.map((row) => (
                  <tr key={row.metric} className="align-top">
                    <td className="py-4 px-5 text-[15px] font-medium text-[#0A0A0A] whitespace-nowrap">
                      {row.metric}
                    </td>
                    <td className="py-4 px-5 whitespace-nowrap">
                      <span className="font-brand-mono tabular-nums text-[15px] font-semibold text-[#2563EB]">
                        {row.value}
                      </span>
                      {row.measuredLocally && (
                        <span className="block font-brand-mono text-[11px] text-[#6B6B6B] mt-0.5">
                          measured locally
                        </span>
                      )}
                    </td>
                    <td className="py-4 px-5 font-brand-mono brand-type-13 text-[#6B6B6B] whitespace-nowrap">
                      {row.scope}
                    </td>
                    <td className="py-4 px-5 brand-type-13 text-[#404040] min-w-[260px]">
                      {row.meaning}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="px-5 py-4 bg-[#F5F3EF]/40 border-t border-[#E5E2DC] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="brand-type-13 text-[#6B6B6B]">
              Refusal heuristic on unanswerable prompts hit 75% keyword / 100% LLM-judged, with 1/8 attaching a citation while refusing — documented openly in our eval report.
            </p>
            <a
              href={LINKS.evalReport}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center min-h-[44px] brand-type-13 font-medium text-[#2563EB] hover:text-[#1D4ED8] hover:underline shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded-[4px]"
            >
              Read full docs/EVAL.md →
            </a>
          </div>
        </div>
      </Container>
    </section>
  );
}
