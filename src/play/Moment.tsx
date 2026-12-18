/** A highlight clip: plays the stretch of the video between its start and end. */
import { useEventListener } from 'expo';
import { useVideoPlayer, VideoView } from 'expo-video';

export interface MomentClip { momentId: string; title: string; videoUrl: string; startSeconds: number; endSeconds: number; tags: string[] }

export function Moment({ clip }: { clip: MomentClip }) {
  const player = useVideoPlayer(clip.videoUrl, p => {
    p.timeUpdateEventInterval = 0.5;
    p.currentTime = clip.startSeconds;
    p.play();
  });
  useEventListener(player, 'timeUpdate', ({ currentTime }) => {
    if (currentTime >= clip.endSeconds) player.pause();
  });
  return <VideoView player={player} style={{ width: '100%', aspectRatio: 16 / 9 }} />;
}
