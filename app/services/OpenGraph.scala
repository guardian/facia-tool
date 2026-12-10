package services

import java.io.{ByteArrayInputStream, IOException}
import java.net.URI
import java.util.Locale

import org.apache.pekko.stream.Materializer
import org.apache.pekko.stream.scaladsl.Sink
import org.apache.pekko.util.ByteString
import org.jsoup.Jsoup
import play.api.libs.json.{Json, OWrites}
import play.api.libs.ws.WSClient

import scala.concurrent.{ExecutionContext, Future}
import scala.concurrent.duration._
import scala.jdk.CollectionConverters._
import scala.util.Try

case class OpenGraphData(
    title: Option[String],
    description: Option[String],
    siteName: Option[String]
)

object OpenGraphData {
  implicit val writes: OWrites[OpenGraphData] = OWrites { data =>
    Json.obj(
      "title" -> data.title,
      "description" -> data.description,
      "siteName" -> data.siteName
    )
  }
}

object OpenGraph {
  private val maxBytes = 2 * 1024 * 1024
  private val maxRedirects = 5

  class InvalidDestination(message: String) extends IOException(message)

  def validateUrl(value: String): URI = {
    val uri =
      try new URI(value.takeWhile(_ != '#'))
      catch {
        case _: java.net.URISyntaxException =>
          throw new InvalidDestination("Invalid URL")
      }
    val scheme = Option(uri.getScheme).map(_.toLowerCase(Locale.ROOT))
    if (
      !scheme.exists(s => s == "http" || s == "https") ||
      uri.getHost == null || uri.getRawUserInfo != null ||
      uri.getPort > 65535 || uri.getPort == 0
    ) throw new InvalidDestination("Invalid URL")
    uri
  }

  def parse(bytes: Array[Byte], url: URI): OpenGraphData = {
    val doc = Jsoup.parse(new ByteArrayInputStream(bytes), null, url.toString)
    val graph = doc
      .select("meta[property^=og:]")
      .asScala
      .map(tag =>
        tag.attr("property") -> Option(tag.attr("content")).filter(_.nonEmpty)
      )
      .toMap
    def field(name: String): Option[String] = graph.get(name).flatten
    val title =
      field("og:title").orElse(Option(doc.title().trim).filter(_.nonEmpty))
    val host = url.getHost.toLowerCase(Locale.ROOT)
    val isGuardian = host == "theguardian.com" || host == "www.theguardian.com"
    OpenGraphData(
      title,
      field("og:description"),
      if (isGuardian) None
      else field("og:site_name").orElse(Some(host.stripPrefix("www.")))
    )
  }

  def fetch(value: String, ws: WSClient)(implicit
      ec: ExecutionContext,
      materializer: Materializer
  ): Future[OpenGraphData] = {
    val deadline = 15.seconds.fromNow
    Future.fromTry(Try(validateUrl(value))).flatMap { original =>
      def request(current: URI, redirects: Int): Future[OpenGraphData] = {
        val remaining = deadline.timeLeft
        if (remaining <= Duration.Zero)
          Future.failed(new IOException("Upstream request timed out"))
        else
          ws.url(current.toString)
            .withFollowRedirects(false)
            .withRequestTimeout(remaining)
            .stream()
            .flatMap { response =>
              val status = response.status
              if (Set(301, 302, 303, 307, 308).contains(status)) {
                response.bodyAsSource.runWith(Sink.cancelled)
                Future
                  .fromTry(Try {
                    if (redirects >= maxRedirects)
                      throw new IOException("Too many redirects")
                    val location = response
                      .header("Location")
                      .getOrElse(throw new IOException("Redirect missing location"))
                    try validateUrl(current.resolve(location).toString)
                    catch {
                      case _: IllegalArgumentException =>
                        throw new IOException("Invalid redirect")
                    }
                  })
                  .flatMap(request(_, redirects + 1))
              } else if (status >= 200 && status < 300) {
                response.bodyAsSource
                  .idleTimeout(5.seconds)
                  .completionTimeout(deadline.timeLeft.max(1.nanosecond))
                  .runFold(ByteString.empty) { (body, chunk) =>
                    if (chunk.length > maxBytes - body.length)
                      throw new IOException("Upstream response too large")
                    body ++ chunk
                  }
                  .map(body => parse(body.toArray, original))
              } else {
                response.bodyAsSource.runWith(Sink.cancelled)
                Future.failed(new IOException(s"Upstream returned HTTP $status"))
              }
            }
      }
      request(original, 0)
    }
  }
}
