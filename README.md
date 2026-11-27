# Halcyon Botanicals on Graphed

A forward-deployed engineer work sample. I took one customer from a kickoff call to a live dashboard on Graphed, and wrote down the playbook I'd use so the next one takes two days instead of five.

The customer is made up. I generated the data so I could do the whole thing without needing a real company to lend me theirs. Everything else is real: the Graphed CLI, the Graphed warehouse (ClickHouse), a Graphed Cloud project deployed from `graphed.yaml`, and `@graphed-inc/sdk` for the queries.

## The customer

[Halcyon Botanicals](customer/brief.md) is a founder-led Shopify brand selling non-alcoholic aperitifs. They do about $3.4M a year and put 78% of their ad spend on Meta. The founder's complaint goes like this: "We're spending 50% more on Meta than in April and I'm making less money, but Ads Manager says ROAS is fine and my spreadsheet says CAC barely moved."

I planted five problems in the data, each starting on a specific date, so the dashboard and the sanity checks would have something real to catch:

1. A duplicate Meta pixel, installed June 12, that inflates every Ads Manager number by about 60%.
2. A retargeting ad set that counts subscription renewals as conversions.
3. A campaign rename on July 15 that split every campaign in two in GA4 and in the spreadsheet.
4. An influencer discount code that leaked to coupon sites on August 10.
5. The top prospecting ad wearing out through August while its budget kept going up.

The founder's own spreadsheet is in the data too, arithmetic included, so the dashboard can show exactly where their number and the real one part ways.

## What's here

`customer/brief.md` has the customer, their stack, the complaint in their words, and the answer key for the five problems above. `customer/findings-note.md` is the one-page note I'd hand the founder, with every number pulled from the live warehouse.

The `playbook/` folder is the reusable part. There's a thirty-minute kickoff script (the goal is to leave with access and the real problem), a checklist of what to ask the customer for and the five checks to run before trusting any of their numbers, a file of seven ClickHouse queries that find each planted problem and should work on any Shopify-plus-Meta account, a day-by-day runbook for the five-day deployment with a note on why the second one takes two, and the findings-note template, blank and filled in.

The `data/` folder has the generator, which produces 24 months of Shopify history and 7 months of Meta, Google Ads, GA4, Klaviyo and spreadsheet exports deterministically, and a loader that puts the CSVs into Postgres so Graphed's connector can sync them into the warehouse.

`halcyon/` is the Graphed Cloud project. The queries live in `packages/core/src/warehouse.ts`, the Monday board in `packages/dashboard/app/monday/`, the agent in `packages/core/src/meta-ads/`, and the ad creative in `clients/static-ads/`.

## The Monday board

Six panels, laid out in the order I'd want the founder to read them. Each one says which table it comes from.

1. True new-customer CAC by week, next to the number the spreadsheet gives.
2. Meta-reported purchases per Shopify order as a 7-day average, with the June 12 jump marked.
3. Orders split into new, returning and renewal, beside reported CPA by ad set.
4. A creative fatigue table built from the weekly insights pull. (You can't get 7-day frequency out of daily rows, so this needed its own pull.)
5. FERN20 redemptions per week alongside coupon-site referrals.
6. Orders by utm_campaign, which shows each campaign living under two names.

## The Meta ads agent

Graphed's registry has SEO, Google Ads and outbound kits but no Meta kit, so this one is built into the project on the Google Ads kit's shape. A cron job runs every morning at 8:00 Central:

1. Reads the weekly Meta insights for prospecting campaigns only (`[P]` prefix; `[R]` retargeting is excluded on purpose, because its purchases are mostly subscription renewals).
2. Applies fixed rules from `halcyon/clients/meta-ads/client.config.json`: fatigue is 7-day frequency over 3.5 with CTR under 60% of the ad's first four weeks; scaling into fatigue is that plus spend up more than 10% week over week; CPA drift is reported cost per purchase above 1.5x the ad's prior median.
3. Hands the findings, as JSON, to an LLM through Graphed's OpenRouter proxy. The model writes the media buyer a note and orders the actions. It cannot add findings or change numbers, and if it is unavailable the run still completes with a rule-generated note.
4. Stores the run and ranked recommendations in the project's Postgres. The dashboard page at `/meta-ads` shows the note, the recommendations with the evidence behind each, and every run including failures.

Right now it only recommends. There's no Meta credential on the project and `writes.enabled` is false, so turning on writes is a config change for later, once the credential exists.

## The static ads

Five 1080x1350 statics for prospecting. Each one goes after something none of the account's 17 current ads say to a cold audience: how the sugar compares with wine, the subscription offer, the 3-pack as a host gift, price per glass against a bar, and the next morning (without making a medical claim). The style guide, ideas, prompts and finals are in `halcyon/clients/static-ads/`. They were generated with GPT Image 2 through Graphed Tools and recorded in the project's `skill_asset` table so a later agent can find them in project storage. The review notes in `ideas.md` cover the renders, the crops and the label rule every prompt carries.

## Run it

```bash
# Data
python data/generator/generate.py
cp .env.example .env            # SUPABASE_DB_URL (session pooler; the direct host is IPv6-only)
python data/load_supabase.py --drop

# Graphed: connect the Postgres source in the Graphed app with a read-only role
# that can see only the halcyon schema. Fivetran syncs every schema the login
# can see, and the setup flow does not reliably ask which one. Then:
graphed sources list            # note the schema_name for the halcyon tables
graphed secrets set WAREHOUSE_SCHEMA --value <schema_name> --project halcyon-botanicals

# Dashboard
cd halcyon && npm install
graphed dev run -- npm run dev  # local, with warehouse credentials injected
graphed deploy                  # cloud, private behind the Graphed gateway
graphed jobs run meta-ads-daily # first agent run; then open /meta-ads
```

## With a real customer

The next steps are mostly about going from recommending to doing. I'd add the Meta Marketing API credential and let the agent act, starting with something small like capping budget on fatigued ads. I'd put the five statics into a new prospecting ad set on a small budget and let the fatigue rules judge them against Golden Hour. And I'd load the founder's actual Google Sheet through the Sheets connector so the reconciliation panel runs against their live spreadsheet instead of an export.

I'd also send a few things back to Graphed through `graphed feedback`: there's no Meta ads kit in the plugin registry, 7-day frequency needs a separate weekly pull, and the Meta tables don't keep campaign-rename history.
