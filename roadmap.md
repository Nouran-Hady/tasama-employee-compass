# Current tasks
- [x] Switch remaining Ask AI and voice operations to direct OpenAI. Deployed both functions; 22 tests, compilation, independent review, signed-in voice chat, speech, and WAV transcription round-trip passed; employee-only analytics access was correctly denied.
- [ ] Verify a real HR/admin Ask AI answer. Waiting for an authorized HR/admin session; the current signed-in account has employee-only access.
- [x] Switch employee document extraction to direct OpenAI. Deployment, rejected invalid-token request, all 16 tests, and compilation checked; a real provider call through an uploaded document remains part of the upload verification below.
- [x] Remove National ID uploads from intake.
- [x] Add optional supporting-document uploads and AI data-pool extraction.
- [x] Verify intake rules with six tests, confirm private storage access policies, and deploy processing.
- [ ] Verify a real optional-document upload through OCR, data-pool extraction, profile filling, and HR viewing. Signed-in employee access to saved sources and the employee's private CV folder was checked; supporting-document OCR remains unverified because no supporting upload exists for the checked account, and the checked account has no HR role.
