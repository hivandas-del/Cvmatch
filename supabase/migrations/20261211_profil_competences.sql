-- Mon profil : compétences cochées par Hivan ({"Docker": "oui" | "non" | "?"}).
-- "oui" = vraie même si absente du CV (lue par CV MATCH comme les COMPÉTENCES EN PLUS),
-- "non" = écartée par lui (jamais ajoutée au CV ni à la lettre), "?" = à confirmer.
alter table public.search_profiles add column if not exists competences jsonb not null default '{}'::jsonb;

-- Liste de départ : attendus fréquents des annonces absents du CV (à confirmer par Hivan).
update public.search_profiles set competences = '{
  "Microsoft Copilot": "oui",
  "Docker": "?", "LangChain": "?", "Make": "?", "Dataiku": "?", "Databricks": "?",
  "Azure": "?", "AWS": "?", "Google Cloud (GCP)": "?", "PyTorch": "?", "TensorFlow": "?",
  "Hugging Face": "?", "FastAPI": "?", "CI/CD": "?", "Airflow": "?", "dbt": "?", "Spark": "?",
  "SAP": "?", "Salesforce": "?", "Jira": "?", "Agile / Scrum": "?", "NLP": "?",
  "Computer Vision": "?", "Conduite du changement": "?",
  "Espagnol": "?", "Allemand": "?", "Néerlandais": "?", "Russe": "?"
}'::jsonb
where user_id = '6efedf76-4c15-4433-84c0-508161d93297' and competences = '{}'::jsonb;
