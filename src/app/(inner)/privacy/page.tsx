import { Page, Section } from "@/components/ios";
import Tx from "@/components/Tx";

export const metadata = { title: "Moreeb Shots privacy" };

const sections: [string, string[]][] = [
  [
    "Consent comes first",
    [
      "No one photographs your car until you book and agree to it.",
      "Photographers can only add photos to a booking that has your agreement behind it. Without it, uploads are refused.",
      "You agree to two things, one at a time: how we use your data when you sign up, and being photographed when you add your car. We record that second agreement again, with the time, for every booking.",
    ],
  ],
  [
    "Your photos, as they were taken",
    [
      "Photos are not blurred. You, your car and the people in it appear as the photographer took them, because the photos are for you.",
      "You agree for yourself and everyone in your car. If someone in your car doesn't want to be photographed, don't book.",
      "Only cars whose driver has booked are photographed.",
    ],
  ],
  [
    "Your number plate",
    [
      "Your car and your plate are saved on your phone, so you type them once. Each booking also sends us the plate, for two things: the photographers who accept can find your car, and we can recognise it in the photos.",
      "We delete the plate automatically 3 days after the day of the booking. If you cancel, we delete it at once.",
      "If you book for a later day, your plate waits until then. No photo is matched to it before that day.",
    ],
  ],
  [
    "Booking a photographer",
    [
      "You can book for now, for later today, or for any day in the next 180 days, festival or not. We keep the place, the day, the time and your car's colour and model.",
      "Photographers on duty see those. Up to three can accept the same booking, so you have more photos to pick from. Only they also see your plate, until they have sent their photos. No photographer ever sees your name or email.",
      "If you are a photographer, drivers whose bookings you accept see your first name, from your sign-up.",
      "We record when you booked, when photographers accepted, when they started and when they finished. Those times are deleted after 3 days. The booking itself stays in your list.",
      "You can cancel until the first photo is in. Your agreement and your plate for that booking are deleted with it.",
      "The map's pictures come straight from OpenStreetMap, so OpenStreetMap sees your phone's internet address, as any website does.",
    ],
  ],
  [
    "Your location",
    [
      "Your location stays on your phone, unless you share it. Drive times, and how far a car is, are worked out on the phone.",
      "On the day of a booking, a driver can share their live location for 15 minutes, 30 minutes or an hour. Only the photographers who accepted that booking see it, on a map.",
      "We keep only the latest point, never where you were before. It is deleted when you tap Stop, when the time is up, when you cancel, or when every photographer has sent their photos.",
    ],
  ],
  [
    "Other cars are removed",
    [
      "Our server reads the plate. If it can't, Claude looks at the photo (Claude is an AI model by Anthropic). Every other car is erased by LaMa, an open-source image tool, and the sand is filled in.",
      "If we can't tell which car is yours, nothing is erased and you get the photo as it was taken. That photo can't be shared with a link.",
      "If you'd rather keep other cars in your photos, for example your friends', switch off \"Remove other cars from my photos\" under Your car.",
      "Your photos usually appear under a minute after the photographer uploads them.",
      "Some photographers use a drone and upload all their shots at once. Within minutes, each shot goes to every driver with a booking that day whose plate is in it. Shots with no customer's plate are deleted.",
    ],
  ],
  [
    "While we test",
    [
      "Moreeb Shots is being tested with a small group. Before you use it, as a driver or a photographer, we ask for your name and email.",
      "When you sign up you agree to this: while the test runs, Moreeb Shots records your name, your email, how you use the app and any errors, to run the test.",
      "We also record how the app is used: which screens you open and for how long, what you tap, bookings, uploads, processing results, demo purchases, errors and any feedback you send. With it we keep your country and region, your type of device, its system and browser, and the app version. We never keep your IP address.",
      "Your name and email are kept apart from your photos and your plate. Except for a photographer's first name, they never appear in the app. Only the Moreeb Shots team can see them, behind a password, and they are used only to run the test.",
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
    "Sharing a photo",
    [
      "\"Share\" makes a link to one photo you bought. The page shows the photo and a button to book a climb. It never shows your name or your plate number in its text.",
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
