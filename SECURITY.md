# Security policy

## Supported versions

Only the latest release receives security fixes. Please update before reporting.

## Reporting a vulnerability

Please **do not open a public issue** for security problems.

Report it privately through GitHub instead: go to the repository's **Security** tab and choose
**Report a vulnerability** (GitHub private vulnerability reporting). Include:

- what an attacker could do, and what they need (for example, "a crafted `.md` file opened by the user");
- steps or a sample file that reproduce it;
- the md-editor version and your operating system.

You will get an answer within a week. Once a fix is released, the report can be made public and you
will be credited if you wish.

## Scope

Of particular interest:

- a Markdown file that runs script, reads or writes files, or makes the app navigate away when opened;
- ways around the content security policy or the HTML sanitizer;
- problems in how installers or releases are built.
