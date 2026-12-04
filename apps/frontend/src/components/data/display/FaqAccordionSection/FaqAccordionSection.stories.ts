import FaqAccordionSection from "./FaqAccordionSection.astro";

type FaqAccordionSectionProps = Record<string, unknown>;

export default {
  component: FaqAccordionSection,
  title: "Data/Display/FaqAccordionSection",
};

export const Default = {
  args: {
    lang: "es",
  } satisfies FaqAccordionSectionProps,
};
