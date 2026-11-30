import { redirect } from 'next/navigation';
// The marketing site arrives in M5; until then the root opens the console.
export default function Home() { redirect('/app'); }
