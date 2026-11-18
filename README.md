# PeerConnect

PeerConnect helps underclassmen in UW-Madison's College of Computing & AI plan their CS courses. Students sign in with their wisc.edu account, save their major, year and courses, and ask a chatbot that answers from official UW course pages and upperclassmen advice, with sources.

Course help on PeerConnect is not official advising. Always check your plan with an academic advisor.

## Team
- Aanya: database, data collection, chatbot
- Sasha: website, sign-in, profile and chat pages

## Tech
- Next.js, TypeScript, Tailwind CSS (website)
- Supabase (database, sign-in, vector search)
- Vercel (hosting)
- Python (collecting and storing course pages)

## Folders
- `web/` the website
- `ingest/` Python scripts that collect course pages for the chatbot
- `supabase/schema.sql` the SQL that creates our database tables

## Database tables
| Table | What it stores |
| --- | --- |
| profiles | One row per signed-in student: name, major, year, completed_courses, current_courses, interests, role |
| courses | CS courses we cover: code, title, credits, terms_offered, source_url, checked_on |
| prereqs | Prerequisites. Same group_no means OR, different group_no means AND |
| requirements | Major requirements: major, category, course_code, needed_count |
| questions | Questions students post |
| answers | Answers from upperclassmen (from the site or the Google Form) |
| chunks | Pieces of web pages and answers the chatbot searches, with their embeddings |

Every table has Row Level Security on, so nothing can be read or changed until a rule allows it.

## Getting started
Coming soon.