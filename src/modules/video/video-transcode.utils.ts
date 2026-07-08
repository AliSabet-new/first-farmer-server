/** One Arvan VOD manual-transcode output (single quality rung). */
export type ArvanConvertInfo = {
  resolution: string;
  video_bitrate: number;
  audio_bitrate: number;
};

const even = (value: number) => Math.max(2, Math.round(value) - (Math.round(value) % 2));

/**
 * Builds a single manual convert profile from the source video dimensions.
 * Arvan `auto` mode generates a full multi-bitrate ladder; we only request one
 * output that matches the uploaded file so conversion is faster and uses less storage.
 */
export const pickSingleConvertProfile = (width: number, height: number): ArvanConvertInfo => {
  const w = even(width);
  const h = even(height);
  const resolution = `${w}x${h}`;
  const pixels = w * h;

  let video_bitrate: number;
  let audio_bitrate = 96;

  if (pixels >= 1920 * 1080) {
    video_bitrate = 2000;
    audio_bitrate = 128;
  } else if (pixels >= 1280 * 720) {
    video_bitrate = 1250;
  } else if (pixels >= 854 * 480) {
    video_bitrate = 800;
  } else {
    video_bitrate = 500;
  }

  return { resolution, video_bitrate, audio_bitrate };
};

/** Safe fallback when the client could not read metadata (very rare). */
export const DEFAULT_SINGLE_CONVERT_PROFILE: ArvanConvertInfo = {
  resolution: "854x480",
  video_bitrate: 800,
  audio_bitrate: 96,
};
