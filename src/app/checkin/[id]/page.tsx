import { CheckinApp } from "./CheckinApp";

export const metadata = { title: "Check-in" };

// The layout has already checked the user is signed in. Data is loaded on the
// device (from the server when online, from local storage when not).
export default async function CheckinPage({ params }: PageProps<"/checkin/[id]">) {
  const { id } = await params;
  return <CheckinApp movementId={id} />;
}
