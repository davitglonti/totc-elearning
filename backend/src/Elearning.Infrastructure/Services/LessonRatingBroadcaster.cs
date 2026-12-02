using System.Collections.Concurrent;
using System.Threading.Channels;
using Elearning.Application.DTOs;
using Elearning.Application.Interfaces;

namespace Elearning.Infrastructure.Services;

/// <summary>
/// Thread-safe singleton pub-sub broadcaster backed by per-subscriber bounded System.Threading.Channels.
/// </summary>
public class LessonRatingBroadcaster : ILessonRatingBroadcaster
{
    private readonly ConcurrentDictionary<Guid, SubscriberEntry> _subscribers = new();

    public void Publish(LessonRatingLiveEvent ratingEvent)
    {
        ArgumentNullException.ThrowIfNull(ratingEvent);

        foreach (var entry in _subscribers.Values)
        {
            if (entry.CourseId.HasValue && entry.CourseId.Value != ratingEvent.CourseId)
            {
                continue;
            }

            entry.Channel.Writer.TryWrite(ratingEvent);
        }
    }

    public ILessonRatingSubscription Subscribe(Guid? courseId = null)
    {
        var subscriptionId = Guid.NewGuid();
        var channel = Channel.CreateBounded<LessonRatingLiveEvent>(new BoundedChannelOptions(256)
        {
            SingleReader = true,
            SingleWriter = false,
            FullMode = BoundedChannelFullMode.DropOldest
        });

        var entry = new SubscriberEntry(courseId, channel);
        _subscribers[subscriptionId] = entry;

        return new SubscriptionHandle(this, subscriptionId, channel);
    }

    private void Unsubscribe(Guid subscriptionId)
    {
        if (_subscribers.TryRemove(subscriptionId, out var entry))
        {
            entry.Channel.Writer.TryComplete();
        }
    }

    private sealed record SubscriberEntry(Guid? CourseId, Channel<LessonRatingLiveEvent> Channel);

    private sealed class SubscriptionHandle : ILessonRatingSubscription
    {
        private readonly LessonRatingBroadcaster _owner;
        private readonly Guid _subscriptionId;
        private readonly Channel<LessonRatingLiveEvent> _channel;
        private int _disposed;

        public SubscriptionHandle(
            LessonRatingBroadcaster owner,
            Guid subscriptionId,
            Channel<LessonRatingLiveEvent> channel)
        {
            _owner = owner;
            _subscriptionId = subscriptionId;
            _channel = channel;
        }

        public ChannelReader<LessonRatingLiveEvent> Reader => _channel.Reader;

        public void Dispose()
        {
            if (Interlocked.Exchange(ref _disposed, 1) == 0)
            {
                _owner.Unsubscribe(_subscriptionId);
            }
        }
    }
}
