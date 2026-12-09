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
    "Your photos, as they were taken",
    [
      "Photos are not blurred. You, your car and the people in it appear as the photographer took them, because the photos are for you.",
      "When you get a code you agree for yourself and everyone in your car. If someone in your car doesn't want to be photographed, don't get a code.",
      "Only cars whose driver has a code are photographed.",
    ],
  ],
  [
    "Your number plate",
    [
      "When you get a code we ask for your plate number. It is used for one thing: to recognise your car in the photos. It is never used to find photos, and it is deleted automatically after 3 days.",
      "Your photos are found by your code only.",
    ],
  ],
  [
    "Other cars are removed",
    [
      "Overnight, an AI model (Claude, by Anthropic) looks at each photo and picks out your car, first by its plate and then by how it looks. Every other car is erased by LaMa, an open-source image tool, and the sand is filled in.",
      "If your car can't be recognised in a photo, that photo is never shown.",
      "If you'd rather keep other cars in your photos, for example your friends', untick \"Remove other cars\" when you get your code.",
      "Your photos appear the morning after they are taken.",
      "Some photographers use a drone and upload all their shots at once. Overnight, each shot is sent to the driver whose plate is in it. Shots with no customer's plate are deleted that night.",
    ],
  ],
  [
    "No names",
    [
      "We don't ask for your name, phone or email. We keep your code and the time you agreed, nothing else.",
      "Photographers are anonymous codes too.",
    ],
  ],
  [
    "Your photos are kept short and private",
    [
      "Photos are stored privately. Before you buy, you only see a watermarked preview.",
      "Location data (GPS) is removed from every photo.",
      "Photos nobody buys are hidden 24 hours after they appear and then deleted automatically.",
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
