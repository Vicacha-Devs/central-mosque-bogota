import MediaArchiveSection from "./MediaArchiveSection.astro";

type MediaArchiveSectionProps = Record<string, unknown>;

export default {
  component: MediaArchiveSection,
  title: "Data/Display/Media/MediaArchiveSection",
};

export const Default = {
  args: {
    lang: "es",
  } satisfies MediaArchiveSectionProps,
};
