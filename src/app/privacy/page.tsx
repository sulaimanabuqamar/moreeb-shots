export const metadata = { title: "Privacy · Moreeb Shots" };

export default function Privacy() {
  return (
    <article className="card space-y-4 text-sm leading-relaxed">
      <h1 className="text-2xl font-black text-dusk">What we store</h1>
      <p>
        Moreeb Shots is a student demo for the Tatweer Hackathon. It is designed around UAE Federal
        Decree-Law 34/2021 (Art. 44, photographing people without consent) and the PDPL (Federal
        Decree-Law 45/2021).
      </p>
      <h2 className="font-bold">Drivers</h2>
      <ul className="list-disc space-y-1 pl-5">
        <li>You agree on the consent screen before anyone photographs your car.</li>
        <li>We store only your claim code and the time you agreed. No name, phone, email or plate.</li>
        <li>Your photos can only be found with your claim code.</li>
      </ul>
      <h2 className="font-bold">Photos</h2>
      <ul className="list-disc space-y-1 pl-5">
        <li>
          Cars only. Faces are detected and blurred on the photographer&apos;s phone; the unblurred
          original never leaves that phone. The photographer also checks every photo and can blur
          anything the detector missed.
        </li>
        <li>Location data (GPS/EXIF) is removed from every photo.</li>
        <li>Number plates are never read, stored or indexed.</li>
        <li>Photos are kept in a private store. Previews are watermarked.</li>
        <li>
          Photos nobody buys are hidden 24 hours after upload and deleted by the storage
          provider&apos;s automatic expiry.
        </li>
        <li>Bought photos are kept 7 days from upload so you can download them, then deleted.</li>
      </ul>
      <h2 className="font-bold">Photographers</h2>
      <ul className="list-disc space-y-1 pl-5">
        <li>Photographers appear only as an anonymous ID (P-XXXXXX). No names.</li>
      </ul>
      <h2 className="font-bold">Payments</h2>
      <p>All payments in this demo are simulated. No money moves and no card details are asked for.</p>
    </article>
  );
}
