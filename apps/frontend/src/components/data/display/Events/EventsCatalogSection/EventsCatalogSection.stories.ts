import EventsCatalogSection from "./EventsCatalogSection.astro";

type EventsCatalogSectionProps = Record<string, unknown>;

export default {
  component: EventsCatalogSection,
  title: "Data/Display/Events/EventsCatalogSection",
};

export const Default = {
  args: {
    lang: "es",
  } satisfies EventsCatalogSectionProps,
};
