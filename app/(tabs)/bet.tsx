import { Redirect, type Href } from 'expo-router';

/** The old address of the Predict tab; links and bookmarks to /bet land on /predict. */
export default function OldBet() {
  return <Redirect href={'/predict' as Href} />;
}
