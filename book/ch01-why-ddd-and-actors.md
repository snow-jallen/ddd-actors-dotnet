# Chapter 1. Taming Complexity: Why Domain-Driven Design Meets the Actor Model

> **In this chapter you will:**
>
> - tell essential from accidental complexity in a charging scenario, and name what CRUD thinking hides;
> - follow one RFID charge from plug-in to receipt in Ohmline's ubiquitous language;
> - explain why Ohmline gives every aggregate exactly one writer instead of using distributed transactions;
> - map aggregates, repositories, process managers and Anticorruption Layers onto Akka.NET, and say what actors do not give you;
> - place a rule in the functional core or the actor shell using `Decide` and `Evolve`;
> - install the pinned .NET 11 SDK, check out a section tag and run `tools/verify-tags.sh`.

> **Starting point:** none. The sample repo begins at this chapter's first tag. Clone it as described in "How to follow along" at the front of the book, and run `git checkout ch01-s02` when you reach section 1.2.

::: story

## The story: Forty minutes

I wasn't at the depot on Tuesday. What I have is Rachel's shift sheet, and I have read it enough times now that I can see the morning.

At 07:40 she was in the depot office watching the live board. Five cars were on charge at 38 kW each. The depot's connection is good for 200 kW and we keep 10 back, so 190 was everything we had to give, and the five of them had it.

Then two things happened in the same second. Northgate Grid, who own the wires, sent a notice: give back 40 kW for an hour. And a sixth driver held a card to connector `OHM-SLC-0043/2`.

The board did the subtraction for her. Limit 160, draw 190.

Rachel waited for the draw to come down. At 07:44 it hadn't, and she phoned Doug. He went through six chargers looking for the broken one and couldn't find it.

"They're all doing what they were told," he said.

"Then somebody told them wrong."

At 08:20 he stopped looking and turned each one down by hand. Rachel wrote both times on the sheet, and the difference, forty minutes. Then she asked him to show her how he'd done it. I keep going back to that line. She was getting ready for the next one.

On Wednesday Janet put everybody who might explain it into one meeting room. I was there because the driver app's API is mine, and somebody thought the app might have done it. It hadn't, which I enjoyed for about ten minutes.

I had been at Ohmline five years by then, and to that building I was "the app's API person". Twice I had asked to work on the charging side, which is the thing the company actually sells, and twice I had been told after the next release. That meeting room was the nearest I had come.

Northgate's penalty would be on the next invoice, Janet said. Russ, who runs Finance, had taken the chair by the door. He wrote that on a sheet of paper folded lengthwise, put the sheet in his inside pocket and left. He had heard the part that was his.

"Tell me what it did," Janet said to the rest of us.

Kevin had brought the logs, and he explained them the way you'd explain your own handwriting. "Two of my handlers ran at once. One read the five cars, scaled them down to fit 150 and saved. The other read the same five, still at 38, shared the old 190 among six and saved a moment later. Its numbers won."

"Which one is broken?"

"Neither." He put his tests on the projector, all passing. "Give either one Tuesday by itself and it does the right thing."

Nobody spoke. I can't leave a silence alone, so I was at the whiteboard before I had decided to stand up. "It's one database, and whoever saves last wins. Split it up. Three services: sessions, chargers, payments."

I had wanted to say that in front of Janet for a long time. Kevin let me finish the third box.

"Tuesday's rule," he said. "Which of your three does it live in?"

My pen went to "sessions" and stopped there, because the rule needed the chargers as well. "I'll come back to that," I said. Kevin nodded as if I had given him a date.

Janet asked what she could buy so that Tuesday didn't happen again. Kevin, naturally, had a printed list: a bigger database server, a second, monitoring that phones somebody.

The woman at the end of the table, whom I had taken for Northgate's, was Linda, a contractor on her first day. "Janet, what does Ohmline promise Northgate at the depot? One sentence."

"That the site never draws more than it is allowed."

"Kevin, which item on your list owns that sentence?"

He read down his own list, and it took him a while. "None of them. Neither handler does either. It's true as long as they don't run in the same second."

Janet folded the list and kept it. "Kevin, what can you do by Friday?"

"Stop those two saving over each other."

"Do that. Emily, from tomorrow the Sessions team is yours, and so is whatever replaces this. Kevin joins you when his fix is in."

I said yes. I was still holding the pen.

Doug had sat through all of it with his arms folded. "That'll be the third rewrite since I started. The first two never asked me anything."

"Then this one starts there," Linda said. "Emily, before you draw another box, follow one charge with Doug. Plug to receipt."

It was on the stairs that I worked out what I had been given: a rebuild I couldn't describe yet, and the man who had ended my only idea in under a minute.

:::

## 1.1 Essential versus accidental complexity

In ["No Silver Bullet: Essence and Accidents of Software Engineering"](https://www.cs.unc.edu/techreports/86-020.pdf) (1986, reprinted in [*IEEE Computer* in 1987](https://doi.org/10.1109/MC.1987.1663532)), Fred Brooks split software's difficulty in two: *essence*, the concept itself (data, relationships, algorithms), and *accidents*, the difficulties of expressing it in particular languages, machines and tools. Much accidental difficulty was already gone, so no new tool could promise a tenfold gain.

Ohmline's essence is its rules; its accidents are HTTP retries, JSON mapping and lock ordering. "Two requests arrive in the same second" is essential: the domain must say what happens. "The last save wins" is accidental: it cannot happen if one piece of software owns the rule and sees requests in order.

### Modeling failures that look like infrastructure failures

Microservices split by table deploy separately but change together: every start needs chained synchronous calls, a shared database or a distributed transaction. The network gets the blame, but the boundaries follow the data. Domain-Driven Design (DDD) draws boundaries around rules instead: bounded contexts, each the area where one model applies (Chapter 5), and aggregates (Chapter 7).

### The cost of CRUD thinking

CRUD thinking treats the domain as rows to create, read, update and delete: `Status = 'Stopped'` loses *why* a session stopped (the driver, the spend cap or a curtailment), and the why decides the price (section 8.6). Rules scatter into controllers, nightly jobs and stored procedures, leaving Martin Fowler's [*anemic domain model*](https://martinfowler.com/bliki/AnemicDomainModel.html) (2003). CRUD suits simple contexts (Billing, section 16.3) but is costly where rules are rich and change often.

When two correct pieces of code together produce a wrong result, state the violated rule in one sentence a domain expert would accept. Which code owns it? If "several" or "none", the bug is in the model.

## 1.2 Meet Ohmline: one charge, told end to end

Ohmline, a fictional charge point operator with about 300 sites, promises to:

- keep every site within its grid limit, less what the grid operator asks back;
- price every session from the tariff in force when it started;
- take payment as a card hold, later captured or released.

Its charger protocol is a simplified subset in the style of [OCPP 1.6](https://openchargealliance.org/protocols/open-charge-point-protocol/) JSON (OCPP 1.6J), with no claim of conformance.

### One site

A *site* has one grid connection, so one power budget. The sample's primer draws the bus depot:

*File: docs/ohmline-primer.md @ ch01-s02*

```mermaid
flowchart TB
    grid(["Northgate Grid (grid operator)"])
    subgraph site["Site slc-depot"]
        conn["Grid connection: limit 200 kW, safety margin 10 kW"]
        cp41["Charge point OHM-SLC-0041"]
        cp42["Charge point OHM-SLC-0042"]
        cp43["Charge point OHM-SLC-0043"]
        c411["Connector OHM-SLC-0041/1"]
        c412["Connector OHM-SLC-0041/2"]
        c421["Connector OHM-SLC-0042/1"]
        c422["Connector OHM-SLC-0042/2"]
        c431["Connector OHM-SLC-0043/1"]
        c432["Connector OHM-SLC-0043/2"]
        conn --> cp41 & cp42 & cp43
        cp41 --> c411 & c412
        cp42 --> c421 & c422
        cp43 --> c431 & c432
    end
    grid -->|"supply and curtailment requests"| conn
```

Each *charge point* has two *connectors* of 5 kW to 50 kW each, so six cars could ask for 300 kW. The 200 kW limit less the 10 kW *safety margin* leaves an *effective capacity* of 190 kW.

### One charge, end to end

At 07:52 a driver plugs into `OHM-SLC-0042/1` and taps her RFID card. Driver Accounts checks its *id token*. Tariffs copies the *tariff* into a *tariff snapshot* that later changes never touch: USD 0.42 per kWh, a USD 1.00 session fee, and an *idle fee* of USD 0.40 per minute after a 15-minute *grace period*. Billing asks payment provider TallyPay for a USD 40.00 *hold*, which is also the *spend cap*: charging stops when the cost reaches it. Site Energy's *fair-share allocation* grants 38 kW (190 kW across five sessions), sent as a *charging profile*.

During the *charging session* a *meter reading* every minute reports cumulative energy in Wh, which must never decrease. At 08:15 a one-hour *curtailment* of 40 kW cuts the effective capacity to 150 kW and this connector to 30 kW. At 08:40 the car is full: the session is *suspended by the EV*, not Ohmline, starting the grace period.

She unplugs at 09:05 after 27.6 kWh. The *price breakdown* is USD 11.59 for energy, USD 1.00 for the session and USD 4.00 for ten idle minutes: USD 16.59. Billing *captures* that, releases the rest and issues a receipt.

Starting takes seconds, charging hours, settlement perhaps longer. Five contexts each decided part.

### Why this domain and not e-commerce

Unlike e-commerce, charging has quantitative *invariants*, rules that must always hold ("at most 190 kW"), and rules about time.

### The sample repo is born

`docs/ohmline-primer.md` (tag `ch01-s02`) holds this charge in 11 steps and the sample's five invariants.

Each section with code is one commit on `main`, tagged `chNN-sMM`; other sections have no tag. The README lists the commands:

```bash
# File: README.md @ ch01-s02
git tag --list 'ch*'                    # every section tag, in book order
git checkout ch01-s02                   # the sample as it is at the end of section 1.2
git diff ch01-s02 ch01-s03 --stat       # which files section 1.3 changed
git diff ch01-s02 ch01-s03 -- docs      # the same diff, limited to one folder
git log --format='%h %s' ch01-s02..ch01-s04
git checkout main                       # back to the latest state
```

A checked-out tag leaves you on a detached `HEAD`; to experiment, create a branch with `git switch -c my-experiments ch01-s02`.

> **Try it**
>
> ```bash
> git checkout ch01-s02
> git show --stat --format='%h %s' ch01-s02
> ```
>
> Git prints the annotated tag's header first, then the commit subject `ch01-s02: Meet Ohmline: one charge, told end to end` and `5 files changed, 702 insertions(+)`.

::: story

## The story: Three capacities

I parked my hatchback, which was eleven years old and ran on gas, on the street side of the depot fence. Doug watched me do it and said nothing, which I took for a remark.

The depot's electrical room is a cupboard that hums. By Thursday afternoon I had spent two hours behind Doug, following one charge, and I had written the word "capacity" eleven times without being sure once what I meant. So I asked the electrician at the main breaker what the depot's was.

"Two hundred kilowatts. That's the connection."

"A hundred and sixty," Doug said from the doorway. He had Tuesday's notice folded in his shirt pocket and took it out to show me. "He's telling you what's bolted to the wall. I'm telling you what we were allowed."

I wrote down both. Back at the office I asked Kevin the same thing, with Doug standing next to me, and I didn't tell him what the other two had said. I am not proud of that. I wanted, once, to know something he didn't.

"On Tuesday, 150," Kevin said. "We keep 10 back, so 150 is what there was to hand out. I wrote the allocator. It has never given anybody a share of 160."

Three people and three numbers, and not one of them wrong. I asked where the system kept it, and Kevin opened the old database. There is one `Capacity` column, with one value for each of about 300 sites.

"Which of the three is in a row?" I asked.

"Depends who filled it in. All three are in here somewhere."

"Then rename it. Today. Ten minutes, and the name stops lying."

"To what?"

I didn't have a name. He gave me a moment to notice that.

"And then there's everything that reads it," he said. "Eleven reports that I know of. There's a twelfth in Finance, which I only hear about when I break it."

"So we leave a column we know is wrong."

"It's wrong the same way every month. Rename it and it's wrong a new way, on a day I don't pick."

Doug had been working something out. "Which one did the start handler think it had on Tuesday?"

"A hundred and ninety. Mine, as it stood at 07:39."

That bothered Kevin enough to send him into the history, and for a few minutes Doug and I watched the back of his head. He found the commit where the column stopped meaning one thing. "Four years old. The message says 'fix capacity'. The author is me." He sat back. "I'd like a word with him."

It was the first time I had liked him.

"Write it down this time," Doug said. "Which word goes with which number. Before you build anything on top."

"Would you read it?" I asked.

He thought about it properly. "Nobody's shown me one before. Keep it short."

"And the decisions," Kevin said. "Somewhere the next person finds them, which isn't a commit message. I was the next person."

So the column kept its name, and I owed Doug a page. I wrote 200, 160 and 150 on a clean sheet, with Tuesday's 190 under them. By the end of the day I had one word to put beside four numbers.

That evening was a warm one, the middle of September, and I sat at my kitchen table with the window open and the sheet in front of me. I took a pen out of the glass insulator on the sill and phoned my father, who climbed poles for the power co-op in Vernal for thirty years. The insulator came from him, blue-green, off an old pole, the day I moved out. He had been retired four years by then, and he still answered the kitchen phone as if it might be dispatch.

"Walt."

"It's me."

"It's Thursday."

I told him I had been given a team. Then I told him about Tuesday, and what the thing I'd been given is supposed to do, which took longer, and he let it. My mother, after thirty years of fourth graders, would have had questions by then, but she didn't come on the line.

"How much capacity has that depot got," he said, and before I had my mouth open, "Nameplate, or what they'll let you pull?"

I looked at the sheet. That was two of my three in one breath, from a man who has never read a line of code. The third was new to him. "Ten what," he said, when I told him we kept ten back.

"Kilowatts."

"Anything trip on Tuesday."

"No."

"Then the wire was fine with it. It's the paper that minded." I heard him put his cup down. "This fellow who built the old one works for you now. How's he taking it."

I said fine. I had no idea how Kevin was taking it.

:::

## 1.3 Models, language and the people who know the business

One word with several meanings, such as "capacity", is a modeling defect. Eric Evans's [*Domain-Driven Design*](https://www.informit.com/store/domain-driven-design-tackling-complexity-in-the-heart-9780321125217) (2003) answers with five ideas his [*Domain-Driven Design Reference*](https://domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf) (2015) groups under "Putting the Model to Work" (part I, pp. 1–8):

- **Model-Driven Design.** The code *is* the model; they change together.
- **Ubiquitous Language.** One language, built with domain experts, used in conversation, documents, type names and test names, but only *within* a bounded context (Chapter 5). Changing the language changes the model.
- **Hands-on Modelers.** Modelers touch the code, and coders take part in modeling.
- **Refactoring Toward Deeper Insight.** Models improve in jumps, when one word proves to be two concepts (section 8.6).
- **Continuous Integration.** Everyone in a context merges often, automated tests flag fragmentation quickly, *and* everyone keeps exercising the language (*DDD Reference*, p. 5).

### Events are forever

In an event-sourced system, which stores every change as an event, the history *is* the data: an event written as `ConnectorFaulted` keeps that name forever. Renaming means a new event type and translating old ones on reading (Chapter 20).

### The code: a glossary and decision records

Tag `ch01-s03` adds `docs/glossary.md`, 13 terms under this rule:

*File: docs/glossary.md @ ch01-s03*

> This is the ubiquitous language of Ohmline. Use these words exactly as written here: in
> conversations, in documents, in type and member names, and in test names. When a conversation
> produces a better word, change the glossary first and the code in the same commit.

The glossary settles "capacity": *Effective capacity* (Site Energy) is "Grid connection limit minus active curtailment minus safety margin".

Every decision expensive to reverse gets an Architecture Decision Record (ADR): context, decision and consequences, after Michael Nygard's ["Documenting Architecture Decisions"](https://cognitect.com/blog/2011/11/15/documenting-architecture-decisions) (2011). ADR 0000 adopts it:

*File: docs/adr/0000-record-architecture-decisions.md @ ch01-s03*

> - Files are named `NNNN-short-title.md`, numbered from `0000` in order. A number is never reused.
> - Each record starts from `docs/adr/template.md` and names the book section (`chNN-sMM`) that
>   introduces it.
> - A record is written in the same commit as the change it explains.
> - Once accepted, a record is not edited, apart from its status line and links. A changed decision
>   gets a new record, and the old record's status becomes "Superseded by NNNN".

> **Try it**
>
> ```bash
> git checkout ch01-s03
> git diff ch01-s02 ch01-s03 --stat
> git diff ch01-s02 ch01-s03 -- docs/ohmline-primer.md
> ```
>
> The first diff ends with `4 files changed, 78 insertions(+), 1 deletion(-)`. The second shows the one reworded sentence, which now says the glossary "defines the most important of them and grows with the book".

::: story

## The story: A transaction around both

By nine on Friday Kevin had Tuesday as a test: a notice and a card in the same second, six cars sharing 190 kW. He turned his screen so Linda and I could watch it fail. He seemed pleased with it, the way you are pleased to finally catch the mouse.

"Two fixes," he said. "One database transaction around both handlers, so the second waits for the first. Or a version column on the allocations, so whichever saves second gets stopped."

I had been waiting since Wednesday for somebody with authority to tell him this was the wrong kind of fix. I looked at Linda.

"That works," Linda said. "While both handlers save to one database, either works. I'd ship the smaller one today."

"That's all?" I said.

"It's a good patch."

So Kevin took the version column, and by noon it was live at every site. He wrote to Janet that the sequence that occurred on Tuesday could not recur. I noticed the noun. He hadn't written that Tuesday couldn't.

Linda waited until the note had gone. "Try another one. A card and the app, on one connector, in the same second. Each reads the connector as free."

"Version column on the connector. Same fix."

"What else does a start need before the car gets any power?"

He counted on his fingers. "A good token. Power at the site. A hold on the card, at TallyPay."

"Is TallyPay inside your transaction?"

"TallyPay is an HTTP API at another company. It doesn't join things. It answers requests."

Here, I thought, was my opening. I started a list of ways to make several systems commit together, and I had two of them down when I looked up and saw that Kevin was already somewhere past me, and not enjoying it.

"Say it would join," he said. "Split up the way you wanted on Wednesday: connector, token, site power, TallyPay. Four things, and every one has to say yes before a car starts." He turned over a printout and multiplied by hand. "Each of them up 99.9 percent of the time. All four at once, about 99.6. We'd have built that on purpose. The patch is still right for today."

"For as long as it's one database," Linda said.

I crossed out my two ways. What was left in my notes was a question, so I read it out. "If it isn't a lock, and it isn't a transaction round everything, what else gives a rule one owner?"

Linda took a long time over that. "A telephone switch ran one small process for each call. No process ever shared a call's state with another."

"One per call," Kevin said. "So when two things wanted the same call..."

"That's where I stop. I know switches. I don't know chargers. Whatever plays the part of a call here has to come from the people who do."

"That isn't an answer."

"No. It's somewhere I've seen one."

I wrote "one small process per call, shares nothing" on a page and tore it out to take to lunch. Kevin had turned back to his screen, where the patch was doing exactly what he had told Janet it would. I have never seen anyone ship a fix and look so little cheered by it.

:::

## 1.4 Consistency without distributed transactions

Two requests to start a session reach one connector together. Both read it as *Available* and write *Occupied*, and "a connector hosts at most one session" breaks silently. In one database, a row lock or version column prevents this. But the token, power budget and TallyPay hold live elsewhere.

### Why two-phase commit does not save you

In two-phase commit (2PC), a coordinator asks each participant to *prepare* (write durably, lock, vote) and, if all vote yes, to *commit*. A yes-voter holds its locks across network round trips until it hears the outcome; if the coordinator fails first, that participant is *in doubt*, blocking everyone needing those rows. Availability multiplies: four participants at 99.9% give about 99.6%. TallyPay's HTTP API will never take part.

### Helland's entities and activities

In ["Life Beyond Distributed Transactions: An Apostate's Opinion"](https://www.cidrdb.org/cidr2007/papers/cidr07p15.pdf) (CIDR 2007, revised in [*ACM Queue* in 2016](https://doi.org/10.1145/3012426.3025012)), Pat Helland argues that ever-growing systems share one shape:

- Data is divided into **entities**, each uniquely keyed and updated atomically. No transaction spans two entities.
- Work across entities is an **activity**: each entity tracks its partners and agrees by message.
- Messages may be resent, so receivers must be **idempotent**: handling twice has the effect of handling once.
- The business handles uncertainty with tentative operations (payment holds), later confirmed or cancelled.

Within one machine, Martin Thompson's [*single-writer principle*](https://mechanical-sympathy.blogspot.com/2011/09/single-writer-principle.html) (2011) says data only one thread writes needs no locks.

### The code: ADR 0001

Tag `ch01-s04` applies this to DDD's *aggregate* (Helland's entity), a consistency boundary whose invariants are checked together (Chapter 7):

*File: docs/adr/0001-single-writer-per-aggregate.md @ ch01-s04*

> We will give every aggregate exactly one writer at a time.
>
> - An aggregate (a charge point, a charging session, a site's power budget, an id token) has a
>   unique identity. At any moment exactly one live instance in the whole system may change its
>   state, and every command for that identity is processed by that instance, one at a time.
> - No transaction spans two aggregates: no two-phase commit, and no database transaction that
>   writes two aggregates' state.
> - A rule that spans aggregates is carried out by messages between their writers, tracked by an
>   activity (a process manager in DDD terms), and is eventually consistent. Every such message
>   may be delivered more than once, so its receiver must handle it idempotently.

A fourth bullet handles uniqueness by making the unique value an aggregate's identity (section 12.7). One writer for `OHM-SLC-0042` removes the race above without locks, version checks or retries:

```mermaid
sequenceDiagram
    participant Card as Card tap
    participant App as Driver app
    participant CP as Writer for OHM-SLC-0042
    Card->>CP: Start session on connector 1 (token A)
    App->>CP: Start session on connector 1 (token B)
    Note over CP: One command at a time
    CP-->>Card: Accepted, connector 1 is Occupied
    CP-->>App: Rejected, connector 1 is not Available
```

The costs: aggregate boundaries become the central design decision, as rules across them hold only *eventually*. One writer caps throughput (section 15.8). Cross-aggregate queries need read models (Chapter 13). A network partition could create two writers, hence the split-brain resolver (section 12.1) and sequence numbers in the journal, the store of events (section 10.9).

> **Try it**
>
> ```bash
> git checkout ch01-s04
> git diff ch01-s03 ch01-s04 --stat
> ```
>
> The diff reports `1 file changed, 74 insertions(+)`.

::: story

## The story: Something smaller

I spent lunch reading, and came back to the Sessions room with a word older than I am: actors. Kevin and Linda were where I had left them. I drew the depot on the whiteboard as one.

"A box with a queue in front of it. It takes messages one at a time, so the notice and the card can't both go first." I wrote `UpdateStatus` on the arrow going in and stood back, fairly pleased.

"Which rule does it own?" Kevin asked. He had learned that question on Wednesday and it was his now. "Somebody sends your depot a status. Who worked out what the status ought to be?"

"Whoever sent it."

"Then that's who has the rule. Your box takes dictation."

So I put the rule inside. Next to the first box I drew a charge point that takes a start, reads the clock, checks the connector, calls TallyPay for the hold, saves the session and replies.

Kevin followed the steps with one finger. "How do I test it? It calls TallyPay. The hold is USD 40.00, I run my tests a couple of hundred times a day, and I'd like to keep my card. And when it runs twice? Things do. Is that a second hold?"

I went down the steps again myself and could not put my finger on the one that was the rule.

About three Janet came down, and she didn't sit. "Two things. Northgate has read Kevin's note. Their reviewer is a woman called Irene. Irene accepts that Tuesday's sequence is closed. She asks what other sequences could take the depot over its limit, and who at Ohmline answers for it."

"I can't list them," Kevin said. "If I could, I'd have closed them this morning. And nobody answers for it."

"She is not reassured, and I wouldn't be. The second thing is a date. Northgate reviews the depot's agreement on the first Thursday of December. That is twelve weeks, counting this one. One more draw over the limit before then and the agreement ends, which means a bigger connection or chargers switched off, and the bus operator's contract goes with them. Linda is with us for the same twelve weeks. At the review they want something that owns that sentence. Can you have it?"

"Yes," I said.

Janet looked at my two boxes. "Is that it?"

"Those are two things it isn't," Kevin said. "We found both since lunch."

She let that pass. At the door she turned. "Emily. A page, before you go home. What this company is for, in words I could say to a customer."

"Yes."

When she had gone, Linda wrote in the top left corner of the board: the site never draws more than it is allowed. Under it she wrote "Owner:" and left a line.

Kevin drew a box round the sentence and the blank, and printed DO NOT ERASE along the top. "The cleaners do the boards on Fridays." He capped the pen and turned to me. "You've said yes twice since three o'clock, and neither took you a second."

He was right, and I had nothing to say that wasn't a third one.

"So show me on something smaller than the whole system," he said. "One thing I can read all of, and run, and break."

I didn't know what the small thing was. I started with where it would live, because that I could do: an empty solution and one scratch project. By half past four it built on my laptop. Kevin pulled it, and his build failed. We both typed `dotnet --version`, and the two machines gave different answers.

"It builds on mine," I said, and heard how that sounded.

"I believe you." Kevin looked at the empty line in the box. "So far it has one owner, and it's your laptop."

:::

## 1.5 Actors as the runtime for consistency boundaries

In 1973 Carl Hewitt, Peter Bishop and Richard Steiger [proposed the *actor*](https://www.ijcai.org/Proceedings/73/Papers/027B.pdf); Gul Agha's [*Actors*](https://doi.org/10.7551/mitpress/1086.001.0001) (1986) made the model precise. An actor shares no memory and answers messages with three primitives (["A Foundation for Actor Computation"](https://doi.org/10.1017/S095679689700261X), Agha, Mason, Smith and Talcott, 1997): **send** messages to actors whose addresses it knows, **create** new actors, and **become**, choosing its behaviour for the next message.

### The mailbox is the lock

An actor handles its *mailbox* one message at a time, and no other code can reference its state, so it is the single writer. *Become* covers lifecycles: an unbooted charger refuses remote starts (section 2.6). From Chapter 7 lifecycles live in the state, testable without an actor.

### Location transparency

You send to an Akka.NET `IActorRef` the same way for local and remote actors. With cluster sharding (Chapter 12) you address the entity `OHM-SLC-0042`, and the shard region finds or starts it: one writer per identity across a cluster.

### A first map from DDD to Akka.NET

These properties line up with DDD's building blocks:

| DDD concept | Akka.NET construct | Built in |
|---|---|---|
| Aggregate | Sharded persistent actor, one per identity | Chapters 10 to 12 |
| Repository | Shard region: send to an identity | Section 12.2 |
| Process manager (Helland's activity) | Persistent actor with timers | Section 15.3 |
| Anticorruption layer (ACL) | Translating actor around a pure translator | Sections 16.7, 16.8 |

A repository, DDD's way to load and save aggregates, here loads by recovery from the journal and saves by persisting events. Vaughn Vernon's [*Reactive Messaging Patterns with the Actor Model*](https://www.informit.com/store/reactive-messaging-patterns-with-the-actor-model-applications-9780133846836) (2015) explores many such mappings in Scala and Akka.

### What actors do not give you: a model

Boundaries and rules remain modeling work (section 2.10). Actors do not stop four anti-patterns (Appendix C):

- *Anemic actor*: a mutable `Status` string and `UpdateStatus` message, rules left to callers.
- *Logic in Receive*: rules mixed with persistence and payment calls in one handler.
- *One actor per database row*: an actor per connector for a rule one record could check.
- *Ask chains*: awaiting another aggregate's reply mid-decision while its own mailbox stalls.

Before making an actor, ask which invariant it owns.

## 1.6 Functional core, actor shell

If rules mix with effects such as payment calls, tests need the effects or fakes, and replaying stored events after a restart could call TallyPay again or judge yesterday's reservation by today's clock.

Gary Bernhardt's ["Functional Core, Imperative Shell"](https://www.destroyallsoftware.com/screencasts/catalog/functional-core-imperative-shell) screencast (2012) separates them. The *core* makes every decision as a pure function: same inputs, same outputs, no I/O. The *shell* gathers inputs, calls the core and executes its decisions. Most unit tests cover the core; the shell needs a few integration tests.

Jérémie Chassaing's ["Functional Event Sourcing Decider"](https://thinkbeforecoding.com/post/2021/12/17/functional-event-sourcing-decider) (2021) gives an event-sourced core an initial state and two functions (this book omits his `isTerminal`):

*File: docs/adr/0002-functional-core-actor-shell.md @ ch01-s06*

```text
Decide : State × Command → Events | Error
Evolve : State × Event   → State
```

**Decide** holds the rules: it changes nothing and returns events recording what happened, or an error. **Evolve** returns the next state for one event. It never validates or fails: an event is a fact, and refusing it would make the stored history unreadable. Recovery is a *fold* of `Evolve` over stored events; a test is that fold, then one `Decide`.

### The code: ADR 0002 and a vision

ADR 0002 (tag `ch01-s06`) puts the core in `Ohmline.SharedKernel` and the `*.Domain` projects, which reference only the .NET base library. Per command, the shell must:

*File: docs/adr/0002-functional-core-actor-shell.md @ ch01-s06*

> 1. receive the command from the mailbox, one at a time;
> 2. call `Decide` with the current state, the command and the current time;
> 3. persist the events it returns, or reply with the error;
> 4. apply each persisted event with `Evolve`, then reply and send any messages that follow.

The core reads no clock: time and new ids are *inputs* to `Decide`. Live commands and recovery share `Evolve`:

```mermaid
flowchart LR
    subgraph shell["Actor shell"]
        mailbox["Mailbox"]
        clock["Clock"]
        persist["Persist events"]
        reply["Reply and send"]
        journal[("Journal")]
    end
    subgraph core["Functional core"]
        decide["Decide"]
        evolve["Evolve"]
    end
    mailbox --> decide
    clock -->|"now, as data"| decide
    decide -->|"events"| persist
    decide -->|"error"| reply
    persist --> journal
    persist --> evolve
    evolve --> reply
    journal -->|"recovery: fold"| evolve
```

Only values cross the core's boundary. ADR 0002 sums up what lives where:

*File: docs/adr/0002-functional-core-actor-shell.md @ ch01-s06*

> | Lives in the core | Lives in the shell |
> |---|---|
> | Invariants and business rules | The mailbox, which serializes commands |
> | States, commands, events, errors | Persisting events and recovering state |
> | Prices, allocations, deadlines as values | Reading the clock, running timers |
> | What should happen next, as data | Sending messages, calling other contexts |

The commit also drafts `docs/vision.md`, a *Domain Vision Statement* (*Domain-Driven Design*, ch. 15 "Distillation"; [*DDD Reference*](https://domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf), p. 42): the core domain and its value, in brief. Ohmline's core is power allocation, the reason site owners choose it; the rest is bought or kept simple.

### Honest trade-offs

You write more types, and two functions instead of one handler. Immutable state allocates on every change, cheaply at aggregate size. Returning effects as data adds a hop when debugging. Time is split: the core decides when a reservation expires, the shell runs the timer (section 11.4). The split erodes unless the build enforces it (section 5.3). In return, most tests run in milliseconds (Chapter 9), and Akka.NET upgrades leave the model alone (section 21.10).

> **Try it**
>
> ```bash
> git checkout ch01-s06
> git diff ch01-s04 ch01-s06 --stat
> ```
>
> The diff starts from `ch01-s04` because section 1.5 has no tag. It ends with `2 files changed, 114 insertions(+)`.

## 1.7 Setting up the workbench

Tag `ch01-s07` makes builds repeatable.

### Install the SDK

The sample was verified on SDK `11.0.100`, the [first release of .NET 11](https://dotnet.microsoft.com/en-us/download/dotnet/11.0) (2026-11-10). On Windows, use `dotnet-install.ps1` or the installer; on Linux or macOS:

```bash
curl -sSL https://dot.net/v1/dotnet-install.sh -o dotnet-install.sh
chmod +x dotnet-install.sh
./dotnet-install.sh --version 11.0.100 --install-dir "$HOME/.dotnet"
export DOTNET_ROOT="$HOME/.dotnet"
export PATH="$DOTNET_ROOT:$PATH"
```

### `global.json`: the SDK and the test runner

*File: global.json @ ch01-s07*

```json
{
  "sdk": {
    "version": "11.0.100",
    "rollForward": "latestFeature",
    "allowPrerelease": false
  },
  "test": {
    "runner": "Microsoft.Testing.Platform"
  }
}
```

`rollForward: latestFeature` accepts a later 11.0 patch or feature band, never 12.0. xUnit v3 4.x, the sample's test framework, defaults to Microsoft.Testing.Platform (MTP) v2 ([xUnit.net v3 4.0.0 release notes](https://xunit.net/releases/v3/4.0.0)), which [no longer runs through VSTest on .NET 10 and later SDKs](https://learn.microsoft.com/en-us/dotnet/core/testing/microsoft-testing-platform-migration-from-v1-to-v2#compatibility-with-vstest-based-dotnet-test). Without the `test` section, `dotnet test` fails with "[Testing with VSTest target is no longer supported by Microsoft.Testing.Platform on .NET 10 SDK and later.](https://github.com/microsoft/testfx/blob/main/src/Platform/Microsoft.Testing.Platform.MSBuild/buildMultiTargeting/Microsoft.Testing.Platform.MSBuild.targets)" With it, run `dotnet test --solution Ohmline.slnx`.

### Settings for every project

MSBuild imports the nearest `Directory.Build.props` into every project below it:

```xml
<!-- File: Directory.Build.props @ ch01-s07 -->
<Project>
  <PropertyGroup>
    <TargetFramework>net11.0</TargetFramework>
    <!-- LangVersion is deliberately not set: net11.0 defaults to C# 15. -->
    <Nullable>enable</Nullable>
    <ImplicitUsings>enable</ImplicitUsings>
    <TreatWarningsAsErrors>true</TreatWarningsAsErrors>
    <IsPackable>false</IsPackable>
    <Deterministic>true</Deterministic>
    <!-- Reproducible old tags: the vulnerability audit runs as a separate CI job (ch21-s04),
         not in every build. -->
    <NuGetAudit>false</NuGetAudit>
  </PropertyGroup>
  <PropertyGroup Condition="'$(GITHUB_ACTIONS)' == 'true'">
    <ContinuousIntegrationBuild>true</ContinuousIntegrationBuild>
  </PropertyGroup>
</Project>
```

`net11.0` defaults to C# 15, so unions need no preview flag.

With Central Package Management, `Directory.Packages.props` holds every version, and no `PackageReference` carries a `Version`:

```xml
<!-- File: Directory.Packages.props @ ch01-s07 -->
<Project>
  <PropertyGroup>
    <ManagePackageVersionsCentrally>true</ManagePackageVersionsCentrally>
    <AkkaVersion>1.5.76</AkkaVersion>
  </PropertyGroup>
  <!-- ... -->
  <!-- Akka.NET's core packages share $(AkkaVersion). Akka.Persistence.Sql and Akka.Management
       ship on their own schedules, so each has a property of its own (section 21.10). -->
  <ItemGroup Label="Akka.NET">
  </ItemGroup>
  <!-- ... -->
</Project>
```

Packages arrive with their first use. `NuGet.config` allows only nuget.org, so machine-wide feeds cannot affect a tag.

### Containers and the Aspire CLI

From Chapter 12, integration tests start Postgres in Docker or Podman; rootless Podman on Linux needs its Docker-compatible socket:

```bash
systemctl --user enable --now podman.socket
export DOCKER_HOST=unix:///run/user/$(id -u)/podman/podman.sock
```

The Aspire CLI 17, from [aspire.dev](https://aspire.dev/get-started/install-cli/), runs section 12.10's local multi-node cluster.

### Following along

Each **Try it** box diffs against the previous tag and, from section 2.1, runs the tests.

### Checking every tag

`tools/verify-tags.sh` verifies each tag in a temporary git worktree, never touching yours:

```bash
# File: tools/verify-tags.sh @ ch01-s07
# ...
verify() {
  (
    cd "$tree"
    dotnet build Ohmline.slnx -warnaserror
    dotnet test --solution Ohmline.slnx
  ) || return 1

  local leftovers
  leftovers="$(git -C "$tree" status --porcelain)"
  if [[ -n "$leftovers" ]]; then
    printf 'The build or the tests left files behind:\n%s\n' "$leftovers"
    return 1
  fi
}
# ...
```

Tags without projects (all so far) are skipped because they cannot pass: the build prints `error : Unable to find a project to restore!`, a restore warning that `-warnaserror` promotes to an error, and `dotnet test` stops with `Unhandled exception: The solution configuration '|' is invalid.` Neither is your setup's fault.

> **Note:** the script's `mapfile` needs bash 4 or later; macOS ships bash 3.2, so install a newer bash first.

> **Try it**
>
> ```bash
> git checkout ch01-s07
> git diff ch01-s06 ch01-s07 --stat
> dotnet --version
> tools/verify-tags.sh 'ch01-*'
> ```
>
> The diff ends with `9 files changed, 268 insertions(+)`. `dotnet --version` prints `11.0.100` (or a later 11.0 SDK you installed), because `global.json` selects it. The script prints `skipped (Ohmline.slnx has no projects yet)` for each of the five Chapter 1 tags and ends with `0 passed, 5 skipped, 0 failed`. Without the pattern it would build every tag in your clone.

## Summary

- Essential complexity is the domain's rules; accidental complexity is how code is arranged. Concurrency defects often come from a rule no single piece of code owns, and CRUD updates lose the intent rules depend on.
- One RFID charge touches five contexts on three time scales, and "capacity" alone had three meanings, so Ohmline writes its language down.
- Distributed transactions couple availability and hold locks across the network. Helland's alternative is one atomically updated writer per entity and idempotent messages between writers, recorded as ADR 0001.
- An actor's mailbox gives the single-writer principle a runtime, and sharding extends it across a cluster. Actors give you no model.
- A pure Decider holds the rules and the actor shell holds every effect; tests and recovery share one fold over `Evolve`, at the price of more types and indirection.
- `global.json` pins the SDK and the MTP test runner, CPM pins every package, and `tools/verify-tags.sh` checks every tag.

## DDD canon covered

Domain; Ubiquitous Language; Model-Driven Design; Hands-on Modelers; Refactoring Toward Deeper Insight; Continuous Integration; Distillation (Domain Vision Statement, first draft); Eventual consistency and UX; Idempotency and delivery semantics; Split-brain resolver and the single-writer guarantee; Functional core / actor shell; previews of Aggregate = sharded persistent actor, Shard region as repository, Process manager actor with timers, ACL translating actor and the Anti-pattern catalog.

## Exercises

1. **Reflect.** Find a defect in a system you know where two correct pieces of code wrote the same data. State the violated rule in one sentence. Which component should own it? Weigh moving the rule against the defect recurring.
2. **Reflect.** The vision at `ch01-s06` puts power allocation at the core. Argue for or against treating fair pricing as core too, considering how often each set of rules changes, what a competitor could buy off the shelf, and which mistakes cost most.
3. **Extend.** On your own branch from `ch01-s07`, add "Spend cap" and "Idle fee" to `docs/glossary.md` using the definitions in section 1.2. It worked if `git diff ch01-s07 -- docs/glossary.md` shows exactly two added rows in the existing format.
4. **Extend.** Write a new ADR from `docs/adr/template.md` for a decision Ohmline has not made, such as "duplicate meter readings are ignored", with at least two costs under Consequences. Check it against the rules in ADR 0000.
5. **Break it.** At `ch01-s07`, run `dotnet build Ohmline.slnx` with and without `-warnaserror`. Expect `Build succeeded.` with one warning, then `Build FAILED.` with one error, both reading `Unable to find a project to restore!`. Explain the difference.
