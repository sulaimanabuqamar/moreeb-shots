export const metadata = { title: "Privacy · Moreeb Shots" };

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
      "Every face is found and blurred on the photographer's phone, before the photo is uploaded. The unblurred photo never leaves that phone.",
      "The photographer checks every photo and can blur anything the software missed.",
    ],
  ],
  [
    "No plates, no names",
    [
      "Number plates are never read, stored or searched. Your photos are found by your code only.",
      "We don't ask for your name, phone or email. We keep your code and the time you agreed, nothing else.",
      "Photographers are anonymous codes too.",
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
      "Moreeb Shots is a Tatweer Hackathon 2026 project. Payments are simulated: no money moves and no card is asked for.",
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
