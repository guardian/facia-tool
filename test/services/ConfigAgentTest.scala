package services

import com.gu.facia.client.ApiClient
import com.gu.facia.client.models.ConfigJson
import conf.ApplicationConfiguration
import org.mockito.Mockito.when
import org.scalatest.{FreeSpec, Matchers}
import org.scalatestplus.mockito.MockitoSugar.mock

import scala.concurrent.{Await, Future}
import scala.concurrent.duration._

class ConfigAgentTest extends FreeSpec with Matchers {
  "configuration refresh" - {
    "keeps an empty cache on initial failure and retains the last successful configuration on later failure" in {
      val api = mock[FrontsApi]
      val client = mock[ApiClient]
      val config = ConfigJson(Map.empty, Map.empty)
      val failure = new RuntimeException("refresh failed")
      when(api.amazonClient).thenReturn(client)
      when(client.config)
        .thenReturn(
          Future.failed(failure),
          Future.successful(config),
          Future.failed(failure)
        )
      val agent = new ConfigAgent(mock[ApplicationConfiguration], api)

      agent.get shouldBe None
      intercept[RuntimeException] {
        Await.result(agent.refresh(), 5.seconds)
      } shouldBe failure
      agent.get shouldBe None
      Await.result(agent.refresh(), 5.seconds)
      agent.get shouldBe Some(config)
      intercept[RuntimeException] {
        Await.result(agent.refresh(), 5.seconds)
      } shouldBe failure
      agent.get shouldBe Some(config)
    }
  }
}
