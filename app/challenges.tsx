import { Redirect } from 'expo-router';

/** The server names Friends' Draws "/challenges"; the app lists them under Games. */
export default function Challenges() { return <Redirect href="/games" />; }
