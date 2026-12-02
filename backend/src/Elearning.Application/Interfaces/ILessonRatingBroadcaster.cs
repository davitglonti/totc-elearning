using System.Threading.Channels;
using Elearning.Application.DTOs;

namespace Elearning.Application.Interfaces;

/// <summary>
/// Active subscriber handle for live lesson rating updates. Dispose to unsubscribe.
/// </summary>
public interface ILessonRatingSubscription : IDisposable
{
    ChannelReader<LessonRatingLiveEvent> Reader { get; }
}

/// <summary>
/// Singleton in-process pub-sub broadcaster for real-time per-lesson rating updates over SSE.
/// </summary>
public interface ILessonRatingBroadcaster
{
    void Publish(LessonRatingLiveEvent ratingEvent);
    ILessonRatingSubscription Subscribe(Guid? courseId = null);
}
