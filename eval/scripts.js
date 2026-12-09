// Scripted reps used by the simulator and tests. Each persona gets a strong rep and a weak rep.
export const SCRIPTS = {
  cfo: {
    strong: [
      "Thanks for taking the call, Marcus. I work with regional fleets on fuel costs. Before I say anything about us, what does fuel spend look like for you this year?",
      "That's a big jump. How are routes planned today, and how much of your mileage do you think runs empty?",
      "And when the board asks about cost per mile, how do you measure that today?",
      "You mentioned $6.2 million on diesel and up to 20% empty miles. Fleets your size typically cut fuel 8 to 12% with RouteWise, which on your diesel spend is roughly $500K to $740K a year.",
      "That's fair, everyone claims savings. What would you need to see? We'd run a 60-day pilot on 20 trucks, measure your baseline first, and there's a money-back guarantee. Low Country Logistics saved $410K in year one.",
      "And on price: at 8% fuel savings the payback is under one quarter, so it's paid for by the fuel itself. Does that math work for you?",
      "That's a real concern. Dispatchers can override any route, and we train them on-site and start small with one terminal. Who on your dispatch team would make a good champion?",
      "Would it make sense to set up a pilot proposal for 20 trucks and book 30 minutes Thursday with your ops VP?",
    ],
    weak: [
      "Hi Marcus, I'm with RouteWise. Our platform is the leading AI route optimization solution, we offer real-time analytics, dashboards, integrations with every telematics provider, machine learning, and a world-class team that will transform your entire operation from end to end with cutting-edge technology that your competitors are already using.",
      "Well, our product is really great, um, basically it's like the best on the market and it does a lot of things, like, you know, routing and fuel and stuff.",
      "So can we schedule a demo next week?",
    ],
  },
  it: {
    strong: [
      "Thanks Priya, I'll be quick. How do your clinical teams communicate today when they need to reach a physician fast?",
      "Several minutes is a long time in a code. Do clinicians ever text each other on personal phones?",
      "That audit finding is a real risk. What does your team's bandwidth look like with the Epic upgrade going on?",
      "Since you mentioned the audit finding and the paging delays: CareChat replaces pagers with secure messaging, and Midlands Medical cut paging delays 40%.",
      "That's a valid concern. We're SOC 2 Type II and HIPAA compliant, and we sign a BAA. Would your security team want the SOC 2 report up front?",
      "I hear you on the Epic upgrade. It's SSO with Entra ID and a phased go-live on one unit; median go-live is 6 weeks and our team does the implementation. Does a one-unit pilot fit?",
      "Can we book a 45-minute demo next Tuesday with you and your CNO?",
    ],
    weak: [
      "Hi Priya! How are you?",
      "Great. So I wanted to tell you about CareChat. Our solution is a messaging platform with tons of features, we offer group chats, file sharing, emojis, read receipts, integrations, and it's really easy, basically everyone loves it.",
      "Like I said it's super secure and stuff.",
      "So should we set up a meeting?",
    ],
  },
  owner: {
    strong: [
      "Hey Tony, thanks for picking up. How do you get customers to come back today?",
      "Got it. What are you using for rewards right now?",
      "Lost cards and double stamps, that's frustrating. Loopback replaces punch cards with a digital program on your Square, and cafes see repeat visits go up 15 to 20% in three months.",
      "Totally fair, you're slammed. It plugs into your Square and we do the setup in one afternoon, so there's nothing new to learn. Main Street Bagels added $3,100 a month in repeat sales. What would you want to see in a free month?",
      "Can I come by the Main Street shop Wednesday at 2 to set it up?",
    ],
    weak: [
      "Hey Tony, we offer Loopback, it's like a loyalty thing, um, it does texts and rewards and it's $79 per location per month.",
      "Yeah so it's really good, you should get it.",
    ],
  },
}
