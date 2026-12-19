/** A highlight: its own clip when the server has cut one, else that stretch of the full video. */
import { useEventListener } from 'expo';
import { useVideoPlayer, VideoView } from 'expo-video';

export interface MomentClip { momentId: string; title: string; videoUrl: string; startSeconds: number; endSeconds: number; tags: string[]; clipUrl?: string | null }

export function Moment({ clip }: { clip: MomentClip }) {
  const player = useVideoPlayer(clip.clipUrl || clip.videoUrl, p => {
    p.timeUpdateEventInterval = 0.5;
    p.currentTime = clip.clipUrl ? 0 : clip.startSeconds;
    p.play();
  });
  useEventListener(player, 'timeUpdate', ({ currentTime }) => {
    if (!clip.clipUrl && currentTime >= clip.endSeconds) player.pause();
  });
  return <VideoView player={player} style={{ width: '100%', aspectRatio: 16 / 9 }} />;
}
