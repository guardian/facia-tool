package services

import java.nio.charset.StandardCharsets

import org.scalatest.{FreeSpec, Matchers}
import play.api.libs.json.{JsNull, Json}

class OpenGraphTest extends FreeSpec with Matchers {
  "Open Graph metadata" - {
    "extracts only supported metadata fields" in {
      val body =
        """<html><head><title>Fallback</title>
          |<meta property="og:title" content="Title &amp; text">
          |<meta property="og:description" content="Description">
          |<meta property="og:site_name" content="Site">
          |<meta property="og:extra" content="Additional value"></head>
          |<body>Other page content</body></html>""".stripMargin
      val data = OpenGraph.parse(
        body.getBytes(StandardCharsets.UTF_8),
        OpenGraph.validateUrl("https://www.example.com/page")
      )
      data should be(
        OpenGraphData(Some("Title & text"), Some("Description"), Some("Site"))
      )
      Json.toJson(data) should be(
        Json.obj(
          "title" -> "Title & text",
          "description" -> "Description",
          "siteName" -> "Site"
        )
      )
    }

    "uses title and original hostname fallbacks" in {
      val body =
        "<title>Fallback &amp; title</title>".getBytes(StandardCharsets.UTF_8)
      val data =
        OpenGraph.parse(body, OpenGraph.validateUrl("https://www.example.com/"))
      data should be(
        OpenGraphData(Some("Fallback & title"), None, Some("example.com"))
      )
      (Json.toJson(data) \ "description").get should be(JsNull)
    }

    "omits site name for Guardian URLs" in {
      val data = OpenGraph.parse(
        """<meta property="og:site_name" content="Guardian">""".getBytes(
          StandardCharsets.UTF_8
        ),
        OpenGraph.validateUrl("https://www.theguardian.com/")
      )
      data.siteName should be(None)
      (Json.toJson(data) \ "siteName").get should be(JsNull)
    }
  }

  "Destination validation" - {
    "rejects malformed, non-http and credential-bearing URLs" in {
      Seq(
        "file:///etc/passwd",
        "ftp://example.com/",
        "http://user@example.com/",
        "http://"
      ).foreach { value =>
        intercept[OpenGraph.InvalidDestination](OpenGraph.validateUrl(value))
      }
      OpenGraph
        .validateUrl("https://example.com/path#fragment")
        .toString should be("https://example.com/path")
    }

  }
}
