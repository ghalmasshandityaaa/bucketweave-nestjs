# Security

## Reporting a problem

Do not open an issue. Use "Report a vulnerability" under the Security tab of the repository. Describe the version, how an attacker starts, and what they gain. Do not include real files, signed links or credentials.

You get an answer within seven days. We agree with you on a date for publication and name you if you want.

A problem in storing, signing or the catalog belongs to [bucketweave-node](https://github.com/ghalmasshandityaaa/bucketweave-node). If you are not sure, report it here.

## Supported versions

Before 1.0, only the newest release gets fixes.

## What your application has to do

- **Decide who may do what.** Whoever can inject the client can read, write and delete everything in its namespace. The module adds no routes and no guards. The library's `authorizer` can check every call.
- **Take `callerScope` from the session**, never from the request.
- **Keep errors away from clients.** `BucketWeaveExceptionFilter` answers with the code only. `error.nativeError()` can hold signed links: do not log it.
- **Keep secrets out of the code.** The module reads no environment variables and hands the configuration on without logging it.
