import { Button, Container } from "@/components/brand";
import MagneticCta from "./MagneticCta";

export default function FinalCta() {
  return (
    <section className="bg-[#07080A] text-white py-20 sm:py-28 border-b border-white/[0.10]">
      <Container>
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-8">
          <div className="space-y-3 max-w-[600px]">
            <h2 className="brand-type-48 text-white">
              Inspect your first{" "}
              <span className="brand-serif-italic font-normal text-[#60A5FA]">
                repo
              </span>
              .
            </h2>
            <p className="brand-type-16 text-[#A1A1AA]">
              Sign in with GitHub to add a public repository or document and
              follow answers straight to the source lines.
            </p>
          </div>

          <MagneticCta>
            <Button
              variant="primary"
              surface="dark"
              href="/app"
              cursorLabel="Open"
              className="w-full sm:w-auto shrink-0"
            >
              Get started
            </Button>
          </MagneticCta>
        </div>
      </Container>
    </section>
  );
}
