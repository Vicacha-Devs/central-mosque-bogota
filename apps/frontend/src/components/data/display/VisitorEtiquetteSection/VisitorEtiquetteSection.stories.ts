import VisitorEtiquetteSection from "./VisitorEtiquetteSection.astro";

type VisitorEtiquetteSectionProps = Record<string, unknown>;

export default {
  component: VisitorEtiquetteSection,
  title: "Data/Display/VisitorEtiquetteSection",
};

export const Default = {
  args: {
    lang: "es",
  } satisfies VisitorEtiquetteSectionProps,
};

export const English = {
  args: {
    lang: "en",
  } satisfies VisitorEtiquetteSectionProps,
};
