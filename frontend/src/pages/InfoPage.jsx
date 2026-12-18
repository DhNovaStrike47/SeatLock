import { useEffect } from "react";
import Logo from "../components/Logo.jsx";
import { INFO_PAGES, LAST_UPDATED, SUPPORT_EMAIL } from "../utils/siteInfo";

const mail = (subject) => `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}`;

function Cta({ href, children }) {
  return (
    <a className="btn primary info-cta" href={href}>
      {children}
    </a>
  );
}

/* ---------------------------------------------------------------
   Content of every page. sections: [{ h, p: [paragraphs], ul: [bullets] }]
   after(): extra blocks shown below the sections
   --------------------------------------------------------------- */
const PAGES = {
  about: {
    title: "About SeatLock",
    intro:
      "SeatLock is a concert booking platform built around one idea: you should choose your exact seat, and keep it while you pay.",
    sections: [
      {
        h: "What we do",
        p: [
          "Browse upcoming concerts, open the real seat map, pick the seats you want and lock them while you complete your payment. After you pay, your QR tickets are ready in My bookings, and they are scanned at the entrance.",
        ],
      },
      {
        h: "How seat locking works",
        ul: [
          "The seats you select are held for you for a short time (usually 5 minutes), so nobody else can buy them while you check out.",
          "If the time runs out before you pay, the seats go back on sale and you are not charged.",
          "You can book up to 6 seats at once, unless the organiser sets a different limit for that concert.",
        ],
      },
      {
        h: "What you get",
        ul: [
          "Pick by section, row and seat, with live availability.",
          "Book for friends, with one name per seat.",
          "Save favourite concerts and filter by country and city.",
          "A welcome offer on your first booking.",
          "Secure sign-in with a one-time code sent to your email.",
        ],
      },
    ],
  },

  contact: {
    title: "Contact us",
    intro: "Questions about a booking, a payment or a concert? Write to us and we will get back to you as soon as we can.",
    sections: [
      {
        h: "Include these details",
        ul: [
          "The name and email address on your account.",
          "Your booking ID or the concert name and date.",
          "A short description of what went wrong, and a screenshot if you have one.",
        ],
      },
    ],
    after: () => (
      <div className="info-card">
        <h3>Email</h3>
        <p>
          <a href={mail("SeatLock support")}>{SUPPORT_EMAIL}</a>
        </p>
        <Cta href={mail("SeatLock support")}>Write to us</Cta>
        <p className="info-note">
          For refunds, please use the subject “Refund request”. For organiser or sponsor enquiries, see the pages for Event
          Organisers and Event Sponsors.
        </p>
      </div>
    ),
  },

  blogs: {
    title: "Blogs & guides",
    intro: "Short guides on getting the most out of SeatLock.",
    after: () => (
      <div className="info-articles">
        {[
          [
            "How seat locking keeps your seats safe",
            [
              "When you choose seats, SeatLock holds them for you for a short time, usually 5 minutes. While the hold is active nobody else can pick or buy those seats.",
              "You will see a countdown while you check out. If you pay in time, the seats become yours. If the timer ends, the seats are released automatically and you are not charged.",
            ],
          ],
          [
            "Booking seats for friends: one name per seat",
            [
              "When you book more than one seat, you can enter a different name for each seat. Each seat gets its own QR ticket, so your friends can enter at their own time.",
              "You can book up to 6 seats in one booking, unless the organiser has set another limit for that concert.",
            ],
          ],
          [
            "Using your QR ticket at the gate",
            [
              "After payment, open My bookings and you will find one QR code for every seat. Show the code on your phone at the entrance.",
              "A QR code works once. After it is scanned it shows as USED. Tickets stay valid until a few hours after the concert starts and then show as EXPIRED.",
            ],
          ],
          [
            "Tips for getting the seats you want",
            [
              "Check the day and time that booking opens for your concert and be ready a few minutes early.",
              "Choose your seats quickly and keep your payment method ready, because the hold only lasts a few minutes.",
              "Save the concert with the heart button, so you can find it again easily.",
            ],
          ],
        ].map(([title, paras]) => (
          <details key={title} className="info-article">
            <summary>{title}</summary>
            {paras.map((t) => (
              <p key={t}>{t}</p>
            ))}
          </details>
        ))}
      </div>
    ),
  },

  brand: {
    title: "Brand guidelines",
    intro: "How to use the SeatLock name, logo and colours.",
    sections: [
      {
        h: "Usage",
        ul: [
          "Write the name as “SeatLock”: one word, capital S and capital L.",
          "Keep clear space around the logo at least equal to the height of one seat square.",
          "Do not stretch, rotate, recolour or add effects to the logo.",
          "Do not suggest that SeatLock sponsors or endorses your product without our written permission.",
        ],
      },
    ],
    after: () => (
      <>
        <h3 className="info-h">Logo</h3>
        <div className="brand-logos">
          <div className="brand-panel brand-dark">
            <Logo size="lg" />
          </div>
          <div className="brand-panel brand-light">
            <Logo size="lg" />
          </div>
        </div>

        <h3 className="info-h">Colours</h3>
        <div className="brand-swatches">
          {[
            ["Midnight", "#0f1117"],
            ["Panel", "#181b24"],
            ["Electric blue", "#3b82f6"],
            ["Violet", "#7c3aed"],
            ["Ruby", "#e0115f"],
            ["Go green", "#22c55e"],
          ].map(([name, hex]) => (
            <div key={hex} className="brand-swatch">
              <span style={{ background: hex }} />
              <b>{name}</b>
              <code>{hex}</code>
            </div>
          ))}
        </div>

        <h3 className="info-h">Typography</h3>
        <div className="info-card brand-type">
          <p className="brand-fraunces">Feel the front row.</p>
          <p className="info-note">Headline accents: Fraunces Bold Italic. Everything else: the system sans-serif font.</p>
        </div>

        <p className="info-note">
          Need the logo files or permission for a campaign? <a href={mail("Brand request")}>Email us</a>.
        </p>
      </>
    ),
  },

  privacy: {
    title: "Data & Privacy",
    legal: true,
    intro: "This page explains what information SeatLock collects, why we collect it and the choices you have.",
    sections: [
      {
        h: "Information we collect",
        ul: [
          "Account details: your name, email address and password. Your password is stored only as a secure hash, never in readable form.",
          "Booking details: the concert, seats, attendee names you enter, the booking status and payment reference.",
          "Saved concerts and similar activity inside your account.",
          "Basic technical data needed to keep your session signed in and to protect the service from abuse.",
        ],
      },
      {
        h: "How we use it",
        ul: [
          "To create your account, hold seats, confirm bookings and issue QR tickets.",
          "To send one-time login codes and booking emails.",
          "To prevent fraud, bots and misuse, and to fix problems.",
          "To improve SeatLock.",
        ],
      },
      {
        h: "Payments",
        p: [
          "Payments are handled by our payment partner. We do not store your card, UPI or bank details. We keep only the payment reference and status of your booking.",
        ],
      },
      {
        h: "Sharing",
        p: [
          "We do not sell your personal data. We share data only with service providers that help us run SeatLock (for example payments and email delivery), or when the law requires it.",
        ],
      },
      {
        h: "How long we keep data",
        p: ["We keep booking records for as long as they are needed for tickets, refunds, accounting and legal obligations."],
      },
      {
        h: "Your choices",
        p: [
          `You can ask us to see, correct or delete your data by writing to ${SUPPORT_EMAIL}. Some records may need to be kept by law.`,
        ],
      },
      {
        h: "Your browser",
        p: ["SeatLock stores your signed-in session and display preferences (such as light or dark theme) in your browser."],
      },
    ],
  },

  terms: {
    title: "Terms & Conditions",
    legal: true,
    intro: "By creating an account or booking tickets on SeatLock you agree to these terms.",
    sections: [
      {
        h: "Your account",
        p: [
          "Give accurate information and keep your login details private. You are responsible for what happens under your account.",
        ],
      },
      {
        h: "Bookings and seat holds",
        ul: [
          "Seats you select are held only for a short time. A seat is yours only after your payment is confirmed.",
          "Each concert has a limit on how many seats you can book at once.",
          "Booking opens and closes at the times shown for each concert.",
        ],
      },
      {
        h: "Prices and offers",
        p: [
          "Prices are shown in Indian rupees before you pay. Offers such as the first-booking welcome offer follow the rules shown when you book, and may be changed or withdrawn.",
        ],
      },
      {
        h: "Tickets",
        ul: [
          "Every seat has its own QR code, which works once.",
          "Tickets are valid until a few hours after the concert starts.",
          "Do not copy, sell or share your QR code. Entry can be refused for invalid, used or edited tickets.",
        ],
      },
      {
        h: "Cancelled or changed concerts",
        p: ["If a concert is cancelled, see our Refund Policy."],
      },
      {
        h: "Acceptable use",
        p: [
          "Do not use bots, scripts or other automated tools to hold or buy seats, and do not try to disturb or break into the service.",
        ],
      },
      {
        h: "Our responsibility",
        p: [
          "Concerts are run by their organisers. SeatLock provides the booking service, and to the extent allowed by law we are not responsible for the content, quality or running of a concert.",
        ],
      },
      {
        h: "Changes and contact",
        p: [`We may update these terms from time to time. Questions? Write to ${SUPPORT_EMAIL}.`],
      },
    ],
  },

  refunds: {
    title: "Refund Policy",
    legal: true,
    intro: "When you get your money back, and how to ask for it.",
    sections: [
      {
        h: "You are refunded automatically when",
        ul: [
          "Your payment went through but your seats were no longer held for you. The payment is refunded to the method you paid with.",
          "A concert is cancelled by the organiser. The price of your tickets is refunded.",
        ],
      },
      {
        h: "You are not charged when",
        ul: [
          "Your seat hold runs out before you pay. The seats go back on sale and nothing is taken from you.",
          "Your payment fails. If you had a welcome offer on that booking, it is given back to you.",
        ],
      },
      {
        h: "Other cancellations",
        p: [
          "Once a booking is confirmed, tickets are normally not refundable unless the organiser of that concert allows it. If you have a problem, contact us and we will check with the organiser.",
        ],
      },
      {
        h: "How to ask for a refund",
        p: [
          `Email ${SUPPORT_EMAIL} with the subject “Refund request”, your booking ID and the email address on your account.`,
          "Refunds go back to the original payment method. After we send it, your bank or payment app can take several working days to show it.",
        ],
      },
    ],
    after: () => <Cta href={mail("Refund request")}>Request a refund</Cta>,
  },

  organisers: {
    title: "For Event Organisers",
    intro: "Put your concert on SeatLock and let fans pick their exact seats.",
    sections: [
      {
        h: "What you can do",
        ul: [
          "Create a concert with a poster, artist, venue, date and description.",
          "Design the seating: tiers, sections, rows and seats per row, each tier with its own price.",
          "Choose when booking opens and closes, and how many seats one person can book.",
          "Keep a concert as a draft, publish it when ready, or cancel it.",
          "Follow sales, held seats and sold seats as they happen.",
          "Scan QR tickets at the entrance with the built-in scanner. Each ticket can be used once.",
        ],
      },
      {
        h: "How to start",
        p: ["Send us your concert details and we will set up your organiser access."],
      },
    ],
    after: ({ user }) => (
      <div className="info-cta-row">
        <Cta href={mail("Organiser enquiry")}>Become an organiser</Cta>
        {user?.role === "admin" && (
          <a className="btn ghost info-cta" href="#/admin">
            Go to Admin
          </a>
        )}
      </div>
    ),
  },

  sponsors: {
    title: "For Event Sponsors",
    intro: "Reach people who are about to enjoy live music.",
    sections: [
      {
        h: "Ways to work together",
        ul: [
          "Brand partnerships on selected concerts.",
          "Special offers for ticket holders.",
          "On-site presence at partner events.",
        ],
      },
      {
        h: "Get in touch",
        p: ["Tell us about your brand and the audience you want to reach, and we will come back with options."],
      },
    ],
    after: () => <Cta href={mail("Sponsorship enquiry")}>Talk to us</Cta>,
  },
};

export default function InfoPage({ slug, user }) {
  const page = PAGES[slug] || PAGES.about;
  const label = INFO_PAGES.find((p) => p.slug === slug)?.label || "About Us";

  // a new page always starts at the top
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [slug]);

  return (
    <main className="info-page">
      <nav className="info-crumbs" aria-label="Breadcrumb">
        <a href="#/">Home</a>
        <span aria-hidden="true">/</span>
        <span>{label}</span>
      </nav>

      <h2 className="info-title">{page.title}</h2>
      {page.legal && <p className="info-updated">Last updated: {LAST_UPDATED}</p>}
      <p className="info-intro">{page.intro}</p>

      {(page.sections || []).map((s) => (
        <section key={s.h} className="info-section">
          <h3 className="info-h">{s.h}</h3>
          {(s.p || []).map((t) => (
            <p key={t}>{t}</p>
          ))}
          {s.ul && (
            <ul>
              {s.ul.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          )}
        </section>
      ))}

      {page.after?.({ user })}

      <section className="info-more">
        <h3 className="info-h">More about SeatLock</h3>
        <div>
          {INFO_PAGES.filter((p) => p.slug !== slug).map((p) => (
            <a key={p.slug} href={`#/${p.slug}`}>
              {p.label}
            </a>
          ))}
        </div>
      </section>
    </main>
  );
}