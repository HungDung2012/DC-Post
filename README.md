# DC Post

M? ngu?n ph?n h? Customer n?m trong [Customer-service/](Customer-service/README.md).

```powershell
cd Customer-service
mvn.cmd -f server/pom.xml clean install
mvn.cmd -f test/backend/pom.xml test
npm.cmd --prefix client run build
```

Xem h??ng d?n JDK 21, c?u h?nh m?i tr??ng v? ch?y ?ng d?ng trong [README Customer](Customer-service/README.md).
