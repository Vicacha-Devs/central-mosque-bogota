import FivePillarsSection from "./FivePillarsSection.astro";

type FivePillarsSectionProps = Record<string, unknown>;

export default {
  component: FivePillarsSection,
  title: "Data/Display/FivePillarsSection",
};

export const Default = {
  args: {
    lang: "es",
  } satisfies FivePillarsSectionProps,
};
