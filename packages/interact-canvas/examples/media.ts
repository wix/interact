const KAMPOS_MEDIA =
  'https://cdn.jsdelivr.net/gh/wix-incubator/kampos@7c3f9225de4bf4679fb80e85766aa928bfb5dde2/demo/';

const mediaBase = import.meta.env.VITE_MEDIA_BASE ?? KAMPOS_MEDIA;

export const mediaUrl = (file: string) => `${mediaBase}${file}`;

export const loadVideos = (root: ParentNode = document) =>
  root.querySelectorAll<HTMLVideoElement>('video[data-src]').forEach((video) => {
    video.crossOrigin = 'anonymous';
    video.src = mediaUrl(video.dataset.src!);
  });
