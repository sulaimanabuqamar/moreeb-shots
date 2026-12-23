import { Page, Section } from "@/components/ios";
import Tx from "@/components/Tx";

export const metadata = { title: "Moreeb Shots privacy" };

const sections: [string, string[]][] = [
  [
    "Consent comes first",
    [
      "No one photographs your car until you agree and get a code.",
      "Photographers can only upload photos to a code that has your consent behind it. Without a code, uploads are refused.",
      "You agree to two things, one at a time: how we use your data when you sign up, and being photographed when you get a code.",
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
      "When you get a code we ask for your plate number. It is used to recognise your car in the photos and, if you ask for a photographer from your car, to let the photographer who accepts find your car. It is never used to find photos, and it is deleted automatically after 3 days.",
      "Your photos are found by your code only.",
    ],
  ],
  [
    "Asking for a photographer from your car",
    [
      "You can ask for a photographer without leaving your car. For that we ask your car's colour and model, so a photographer can spot it.",
      "Photographers on duty see the colour, the model and your code. Only the photographer who accepts your request also sees your plate, so he can find your car among the others. No photographer ever sees your name or email.",
      "The photographer who accepts tells us the name you will see, for example their first name. We keep that name with their photographer code, and show it only to the driver whose request they accepted.",
      "We record when you asked, when a photographer accepted, when they started shooting and when they finished. The request, with its colour and model, is deleted after 3 days.",
    ],
  ],
  [
    "Other cars are removed",
    [
      "Our server reads the plate. If it can't, Claude looks at the photo (Claude is an AI model by Anthropic). Every other car is erased by LaMa, an open-source image tool, and the sand is filled in.",
      "If your car can't be recognised in a photo, that photo is never shown.",
      "If you'd rather keep other cars in your photos, for example your friends', switch off \"Remove other cars from my photos\" when you get your code.",
      "Your photos usually appear under a minute after the photographer uploads them.",
      "Some photographers use a drone and upload all their shots at once. Within minutes, each shot is sent to the driver whose plate is in it. Shots with no customer's plate are deleted.",
    ],
  ],
  [
    "While we test",
    [
      "Moreeb Shots is being tested with a small group. Before you use it, as a driver or a photographer, we ask for your name and email.",
      "When you sign up you agree to this: while the test runs, Moreeb Shots records your name, your email, how you use the app and any errors, to run the test.",
      "We also record how the app is used: which screens you open and for how long, what you tap, codes created, uploads, processing results, demo purchases, errors and any feedback you send. With it we keep your country and region, your type of device, its system and browser, and the app version. We never keep your IP address.",
      "Your name and email are kept apart from your photos and your plate. They never appear in the app, in photos or in galleries. Only the Moreeb Shots team can see this information, behind a password, and it is used only to run the test.",
      "Inside the app you are still known by your code only.",
    ],
  ],
  [
    "Your photos are kept short and private",
    [
      "Photos are stored privately. Before you buy, you only see a watermarked preview.",
      "Location data (GPS) is removed from every photo.",
      "Photos nobody buys are hidden 24 hours after they appear and then deleted automatically.",
      "Photos you buy are kept for 7 days so you can download them, then deleted, unless you keep them in your album.",
    ],
  ],
  [
    "Your album",
    [
      "After you buy a photo you can choose to keep an album. Nothing goes in it until you switch on \"Keep my photos in my album\".",
      "Your album holds the photos you bought, each with the date of the climb, so they are there when you come back. It is tied to the account you signed up with on this phone.",
      "Photos in your album are kept until you remove them. Remove one, or switch the album off, and they go back to the 7-day rule.",
      "Photos nobody buys are never added to an album: they keep the 24-hour rule.",
    ],
  ],
  [
    "Booking a climb ahead",
    [
      "You can book a climb for any day in the next 180 days, festival or not. We keep the place, the day, the time of day and your car's colour and model.",
      "Photographers on duty see those, never your name, email or plate. The photographer who accepts is shown to you by the name they chose.",
      "You can cancel a booking any time.",
      "On Hotspots, drive times from you are worked out on your phone. Your location is never sent to us.",
    ],
  ],
  [
    "Sharing a photo",
    [
      "\"Share\" makes a link to one photo you bought. The page shows the photo and a button to book a climb. It never shows your code, your name or your plate number in its text.",
      "\"Hide my plate\" is on unless you switch it off: your number plate is blurred in the shared copy. Your own photo and download stay sharp. When we can't find a plate in the photo, the share screen says so and nothing is blurred.",
      "Anything else visible in the photo can be seen by whoever you send the link to.",
      "We count how many times a link is opened, nothing about who opened it.",
    ],
  ],
  [
    "This is a student demo",
    [
      "Moreeb Shots is a student demo for the Tatweer Hackathon 2026. Payments run in Stripe's test mode: no money moves and no card is charged. Apple Pay, Google Pay and card details go to Stripe only; we never see them.",
      "It is designed around UAE Federal Decree-Law 34/2021 (Article 44, photographing people without consent) and the Personal Data Protection Law, Federal Decree-Law 45/2021.",
    ],
  ],
];

export default function Privacy() {
  return (
    <Page title="Privacy" back>
      <p className="ios-intro t-sub text-stone">
        <Tx s="What happens to your photos, in plain words." />
      </p>
      {sections.map(([title, lines]) => (
        <Section key={title} header={title} prominent>
          {lines.map((l) => (
            <p key={l} className="t-sub mt-2">
              <Tx s={l} />
            </p>
          ))}
        </Section>
      ))}
    </Page>
  );
}
