export const metadata = { title: "Moreeb Shots privacy" };

const sections: [string, string[]][] = [
  [
    "Consent comes first",
    [
      "No one photographs your car until you agree and get a code.",
      "Photographers can only upload photos to a code that has your consent behind it. Without a code, uploads are refused.",
    ],
  ],
  [
    "Cars, not people",
    [
      "Before a photo is uploaded, the photographer's phone blurs the car's whole windscreen and window area, so no one inside can be seen. It also blurs any face it finds.",
      "If no car is found automatically, the photo can't be uploaded until the photographer blurs the windows or confirms there are none.",
      "The photographer also blurs number plates and anything else that was missed, and confirms every photo before upload.",
      "The unblurred photo never leaves the photographer's phone.",
    ],
  ],
  [
    "No plates, no names",
    [
      "Number plates are blurred and never read, indexed or searched. Your photos are found by your code only.",
      "We don't ask for your name, phone or email. We keep your code and the time you agreed, nothing else.",
      "Photographers are anonymous codes too.",
    ],
  ],
  [
    "If you choose to show your face or plate",
    [
      "When you get a code you can tick \"Show my face\" or \"Show my number plate\". Both are off unless you tick them.",
      "If you do, the photographer marks your face or your car's plate in each photo. Only that small part is uploaded unblurred, and it is stored privately. The rest of the windscreen stays blurred.",
      "It only appears in photos you buy, after you tap your own face or plate. Previews stay blurred and watermarked.",
      "Passengers and anyone else in the photo stay blurred. Their faces never leave the photographer's phone.",
      "Your plate is never read as text, never searchable, and never used to find photos. Your choices are saved with your code, nothing else.",
    ],
  ],
  [
    "Your photos are kept short and private",
    [
      "Photos are stored privately. Before you buy, you only see a watermarked preview.",
      "Location data (GPS) is removed from every photo.",
      "Photos nobody buys are hidden after 24 hours and then deleted automatically.",
      "Photos you buy are kept for 7 days so you can download them, then deleted.",
    ],
  ],
  [
    "This is a student demo",
    [
      "Moreeb Shots is a student demo for the Tatweer Hackathon 2026. No payments are taken: no money moves and no card is asked for.",
      "It is designed around UAE Federal Decree-Law 34/2021 (Article 44, photographing people without consent) and the Personal Data Protection Law, Federal Decree-Law 45/2021.",
    ],
  ],
];

export default function Privacy() {
  return (
    <article>
      <h1 className="display text-[34px] leading-none">Privacy</h1>
      <p className="mt-5 text-[17px] leading-relaxed">What happens to your photos, in plain words.</p>
      <div className="mt-10 grid gap-9">
        {sections.map(([title, lines]) => (
          <section key={title}>
            <h2 className="text-[19px] font-bold">{title}</h2>
            {lines.map((l) => (
              <p key={l} className="mt-2 text-[16px] leading-relaxed text-char/85">
                {l}
              </p>
            ))}
          </section>
        ))}
      </div>
    </article>
  );
}
