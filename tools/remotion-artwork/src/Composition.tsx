import { Composition } from 'remotion';
import { LatPulldownArtwork } from './LatPulldownArtwork';

export const MyComposition = () => (
  <Composition
    id="LatPulldown"
    component={LatPulldownArtwork}
    durationInFrames={60}
    fps={30}
    width={1024}
    height={1024}
  />
);
