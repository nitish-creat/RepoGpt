import { Container, Eyebrow, Stat } from "@/components/brand";
import { STORY_CHAPTERS } from "@/lib/marketingContent";
import Reveal from "./Reveal";
import {
  ArchitectureVisual,
  AskVerifyVisual,
  BringEverythingVisual,
  MindMapVisual,
  NeverBlankVisual,
} from "./ChapterVisuals";

const VISUAL_BY_ID = {
  "bring-everything": BringEverythingVisual,
  "ask-verify": AskVerifyVisual,
  "mind-map": MindMapVisual,
  architecture: ArchitectureVisual,
  "never-blank": NeverBlankVisual,
};

export default function StoryChapters() {
  return (
    <section
      id="chapters"
      className="bg-[#F5F3EF] text-[#0A0A0A] py-16 sm:py-24 border-b border-[#E5E2DC]"
    >
      <Container>
        <div className="space-y-20 sm:space-y-28">
          {STORY_CHAPTERS.map((chapter, idx) => {
            const VisualComponent = VISUAL_BY_ID[chapter.id];
            const visualFirstOnDesktop = idx % 2 === 1;

            return (
              <Reveal key={chapter.id}>
                <article
                  aria-labelledby={`chapter-heading-${chapter.id}`}
                  className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center"
                >
                  {/* Visual always comes first on mobile (order-1), alternating on desktop */}
                  <div
                    className={`lg:col-span-7 order-1 ${
                      visualFirstOnDesktop ? "lg:order-1" : "lg:order-2"
                    }`}
                  >
                    {VisualComponent ? <VisualComponent /> : null}
                  </div>

                  {/* Text column: headline (rank 2), number (rank 3, blue), benefit (rank 4) */}
                  <div
                    className={`lg:col-span-5 order-2 space-y-5 ${
                      visualFirstOnDesktop ? "lg:order-2" : "lg:order-1"
                    }`}
                  >
                    <Eyebrow tone="default">{chapter.eyebrow}</Eyebrow>

                    <h2
                      id={`chapter-heading-${chapter.id}`}
                      className="brand-type-32 text-[#0A0A0A]"
                    >
                      {chapter.headline}
                    </h2>

                    <div className="pt-2 border-t border-[#E5E2DC]">
                      <Stat
                        surface="light"
                        value={chapter.statValue}
                        label={chapter.statLabel}
                        caption={chapter.statCaption}
                        measuredLocally={chapter.measuredLocally}
                      />
                    </div>

                    <p className="brand-type-16 brand-text-secondary max-w-[44ch]">
                      {chapter.benefit}
                    </p>
                  </div>
                </article>
              </Reveal>
            );
          })}
        </div>
      </Container>
    </section>
  );
}
