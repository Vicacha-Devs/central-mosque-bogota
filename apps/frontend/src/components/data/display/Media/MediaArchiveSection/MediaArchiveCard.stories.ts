import { getDetailedMediaHighlights } from "@utils/localized-mocks";

import MediaArchiveCard from "./MediaArchiveCard.astro";

type MediaArchiveCardProps = Record<string, unknown>;

export default {
  component: MediaArchiveCard,
  title: "Data/Display/Media/MediaArchiveCard",
};

export const Default = {
  args: {
    item: getDetailedMediaHighlights("es")[0],
    listenOrWatchLabel: "Escuchar o Ver",
  } satisfies MediaArchiveCardProps,
};
