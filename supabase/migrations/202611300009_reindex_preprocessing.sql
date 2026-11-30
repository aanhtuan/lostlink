-- Rebuild vectors with explicit pretrained tokenizer max_length and versioned preprocessing.
update public.reports set revision=revision+1,ai_status='pending' where status='open' and not hidden;
