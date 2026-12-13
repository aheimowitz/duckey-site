# duckey.app

Landing page for [Duckey](https://github.com/aheimowitz/duckey), the 2FA autofill extension for Ente Auth.

Plain static HTML and CSS in `site/`, no build step. Fonts are self-hosted (no Google Fonts requests).

## Routes

| URL | Result |
| --- | --- |
| `/` | Home page |
| `/privacy/` | Privacy policy (`/privacy` redirects here) |
| `/chrome`, `/edge`, `/firefox` | 302 to the store listing |
| `/github` | 302 to the extension's repository |
| `www.duckey.app/*` | 301 to `duckey.app/*` |
| `/*/index.html` | 301 to the folder URL |
| anything else | `404.html` with a 404 status |

These rules live in the CloudFront Function inside `infra/template.yml`. The tests and the local server load that exact code, so what you test is what deploys.

## Develop

```sh
node scripts/serve.mjs        # http://localhost:8080, with production routing
node --test "test/*.test.mjs" # routing rules and every internal link
```

The privacy page is a copy of `PRIVACY.md` from the extension repo. Update both when the policy changes.

## Infrastructure

`infra/template.yml` creates, in **us-east-1** (CloudFront only takes certificates from there):

- a private S3 bucket, read by CloudFront through Origin Access Control
- a CloudFront distribution for `duckey.app` and `www.duckey.app`, HTTP/2 and 3, with security headers (HSTS, CSP and others)
- an ACM certificate, validated through Route53
- Route53 A/AAAA alias records for the apex and `www`
- an IAM role GitHub Actions assumes through OIDC (no stored AWS keys), limited to syncing this bucket and invalidating this distribution

`.app` domains are HTTPS-only in every browser, so an S3 website endpoint alone (HTTP only) won't work. That's why the bucket sits behind CloudFront.

### First-time setup

1. **Domain.** Buy `duckey.app`. Bought through Route53, its hosted zone is created for you. Bought elsewhere, create a public hosted zone in Route53 and set the registrar's nameservers to the zone's NS records.
2. **Stack.**
   ```sh
   PREFIX=$(gh api repos/<owner>/<repo>/actions/oidc/customization/sub --jq .sub_claim_prefix)
   aws cloudformation deploy --region us-east-1 --stack-name duckey-site \
     --template-file infra/template.yml --capabilities CAPABILITY_IAM \
     --parameter-overrides HostedZoneId=<zone id> GitHubSubjectPrefix="$PREFIX"
   ```
   The prefix is how GitHub names the repository in its OIDC tokens. Newer repositories use immutable subjects with numeric IDs (`repo:owner@123/name@456`), which keep trusting the right repository even after a rename.
   Certificate validation makes the first run take a few minutes.
3. **GitHub.** Create an environment named `production` (Settings › Environments) and limit it to the `main` branch. The deploy role trusts only jobs running in that environment. Then set these repository variables from the stack outputs:
   ```sh
   aws cloudformation describe-stacks --region us-east-1 --stack-name duckey-site --query "Stacks[0].Outputs"
   gh variable set AWS_DEPLOY_ROLE_ARN --body <DeployRoleArn>
   gh variable set S3_BUCKET --body <BucketName>
   gh variable set CLOUDFRONT_DISTRIBUTION_ID --body <DistributionId>
   ```
4. **Deploy.** Push to `main`. `.github/workflows/deploy.yml` runs the tests, syncs `site/` to S3 with cache headers, and invalidates CloudFront. Pull requests run the tests only.

## Credits

Fonts: [Bricolage Grotesque](https://github.com/ateliertriay/bricolage) and [Inter](https://github.com/rsms/inter), both under the SIL Open Font License (see `site/fonts/`).
